// FORM-01/02/03 formSubmission (FORM appendix §1, §2). Applies CHG-011 (DEC-027),
// CHG-012 amended (DEC-028), CHG-013 (DEC-028), CHG-016 (DEC-030), CHG-020 (DEC-029),
// CHG-021, CHG-026, CHG-033 Parts A and B, CHG-035; the partner call applies CHG-034
// (partnerTicket.ts). Rejected → legacy: CHG-010 (Others), CHG-018, CHG-019.
import type { Request, Response } from "express";
import { dbExecute, dbExecuteCount, dbInsert, dbSelect, type DbRow } from "../config/db.js";
import { recordWrongCaptcha, MAX_WRONG_CAPTCHA_ATTEMPTS } from "../services/captchaAttempts.js";
import { storeCaptchaCode } from "../services/captcha.js";
import { clientIp } from "../services/clientIp.js";
import { RATE_LIMIT_LOG_MESSAGE, consumeIpLimit } from "../services/ipRateLimit.js";
import { logServerError, writeErrorLog } from "../services/errorLog.js";
import { generateMiootTicketId, queryMessageTable, resolveLanguageId, xssFilter } from "../services/formHelpers.js";
import { createPartnerConsoleTicket, logTicketApiCall, maskedTicketPayload } from "../services/partnerTicket.js";
import {
  PhpTypeError,
  asciiLower,
  get,
  isPhpArray,
  phpIntval,
  phpStringLooselyEqualsOne,
  phpToString,
  phpTrim,
  phpTrimArg,
} from "../services/phpCompat.js";
import { newScanContext, piiBlockMessage, scanPiiNlp } from "../services/pii/scanPii.js";
import { UCP_S } from "../services/pii/pcre.js";
import { GENERIC_ERROR_MESSAGE, SESSION_EXPIRED_MESSAGE, reply, sendJson } from "../services/reply.js";
import { decryptEnvelope } from "../services/session.js";

const EP = "formSubmission";
const QUERY_MAX_CHARS = 2000; // CHG-020 / DEC-029

// Row 12: /^[\p{L}]+(?:\s+[\p{L}]+)*$/u; PCRE $ also passes a final "\n" (appendix §1.5).
const NAME_RE = new RegExp(`^\\p{L}+(?:${UCP_S}+\\p{L}+)*\\n?$`, "u");
// Row 13: bare script names are Script_Extensions (DEC-026).
const CJK_RE = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}]/u;
// Row 15 (no /u; trimmed so no final "\n").
const EMAIL_RE = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,}$/;

const codePoints = (s: string): number => [...s].length;

/** trim($v ?? '') — arrays are a TypeError (CHG-021: generic reply via the catch). */
function field(fd: unknown, key: string): string {
  return phpTrimArg(get(fd, key) ?? "");
}

/** trim((string)($v ?? '')) — legacy casts arrays to "Array"; CHG-021 rejects them instead. */
function castField(fd: unknown, key: string): string {
  const v = get(fd, key);
  if (isPhpArray(v)) throw new PhpTypeError(`${key}: array given`); // CHG-021
  return phpTrim(phpToString(v ?? ""));
}

function sessionParams(sessionId: string, session: DbRow): Record<string, unknown> {
  return { session_id: sessionId, session_token: session.session_token ?? "", mac_id: session.mac_id ?? "" };
}

export async function formSubmission(req: Request, res: Response): Promise<void> {
  const post: unknown = req.body;
  // $sessionId: null until the trim succeeds, then the post value, then the DB value.
  let sessionId: string | null = null;
  // CHG-013: set once this request has claimed the session (status 0 → 2).
  let claimed: DbRow | null = null;

  try {
    sessionId = field(post, "session_id");

    const verified = await decryptEnvelope(req, res, post, EP);
    if (!verified) return;
    const { payload: fd, session } = verified;
    sessionId = phpToString(session.session_id);
    const sid = sessionId;

    // CHG-035: per-IP limit after the envelope check, before any validation or write.
    const limit = consumeIpLimit("formSubmission", clientIp(req));
    if (!limit.allowed) {
      if (limit.firstRefusal) await writeErrorLog(req, sid, EP, "rate_limit", RATE_LIMIT_LOG_MESSAGE);
      reply(res, { status: 0, message: GENERIC_ERROR_MESSAGE });
      return;
    }

    // §1.3 inputs, in legacy order. CHG-033 Part A: the client country_name, city_name and
    // reason_name are no longer read; stored and sent names come from the validated rows.
    const countryId = field(fd, "country_id");
    let missionId = field(fd, "mission_id");
    const cityId = field(fd, "city_id");
    const firstName = xssFilter(field(fd, "first_name"));
    const lastName = xssFilter(field(fd, "last_name"));
    const email = field(fd, "email");
    const reasonId = field(fd, "reason_id");
    const rawReasonOther = castField(fd, "reason_other");
    const rawQueryText = castField(fd, "query_text");
    const reasonOther = xssFilter(rawReasonOther);
    const queryText = xssFilter(rawQueryText);
    const captcha = field(fd, "captcha");
    const privacy = field(fd, "privacy_accepted");
    const terms = field(fd, "terms_accepted");
    const languageId = field(fd, "language_id");
    const languageCode = xssFilter(field(fd, "language_code"));

    // Every request, before validation (DB errors go to the catch).
    const resolvedLanguageId = await resolveLanguageId(languageId, languageCode);
    const ticketId = await generateMiootTicketId();

    // $fail(): error_log row, sealed {status:0, message[, error_code][, field]}.
    // Awaited at every call so a failure while logging or sealing reaches the catch below
    // (CHG-021 generic reply) instead of escaping to the Express error handler.
    const fail = async (type: string, message: string, errorCode = "", fieldName = ""): Promise<void> => {
      await writeErrorLog(req, sid, EP, type, message);
      const body: Record<string, unknown> = { status: 0, message };
      if (errorCode !== "") body.error_code = errorCode;
      if (fieldName !== "") body.field = fieldName;
      reply(res, body);
    };

    // §1.5 validation, first failure wins.
    if (countryId === "") return await fail("validation", "Please select the country where you will apply.");
    if (cityId === "") return await fail("validation", "Please select a city.");
    if (firstName === "") return await fail("validation", "First name is required.");
    if (lastName === "") return await fail("validation", "Last name is required.");
    if (email === "") return await fail("validation", "Email address is required.");
    if (reasonId === "") return await fail("validation", "Please select a reason.");
    if (queryText === "") return await fail("validation", "Please enter your query.");
    // CHG-020 / DEC-029: after the empty check, before the PII scan; counts code points of
    // the submitted text (FORM-submission.md §11 implementation record).
    if (codePoints(rawQueryText) > QUERY_MAX_CHARS) {
      return await fail("validation", "Please enter no more than 2000 characters.", "err_query_length");
    }
    if (captcha === "") return await fail("validation", "Please enter the captcha.", "err_captcha");

    const expected = asciiLower(phpTrim(phpToString(session.captcha_code ?? "")));
    if (expected === "" || asciiLower(captcha) !== expected) {
      // CHG-012 amended: clear only after a wrong captcha; 5 wrong attempts end the session.
      await storeCaptchaCode(session, "");
      const wrong = recordWrongCaptcha(sid);
      if (wrong >= MAX_WRONG_CAPTCHA_ATTEMPTS) {
        await writeErrorLog(req, sid, EP, "validation", "Invalid captcha. Please try again.");
        // FND session-expired reply (plaintext, as decryptEnvelope sends it).
        sendJson(res, { status: 0, session_expired: 1, message: SESSION_EXPIRED_MESSAGE });
        return;
      }
      return await fail("validation", "Invalid captcha. Please try again.", "err_captcha_invalid");
    }

    if (!phpStringLooselyEqualsOne(privacy)) return await fail("validation", "Please accept the Privacy Notice.");
    if (!phpStringLooselyEqualsOne(terms)) return await fail("validation", "Please accept the Terms & Conditions.");

    if (!NAME_RE.test(firstName) || !NAME_RE.test(lastName)) {
      return await fail("validation", "Names may only contain letters and spaces.");
    }
    for (const name of [firstName, lastName]) {
      const min = CJK_RE.test(name) ? 1 : 2;
      const len = codePoints(name);
      if (len < min || len > 50) return await fail("validation", "Names must be between 2 and 50 characters.");
    }
    if (Buffer.byteLength(email, "utf8") > 100) return await fail("validation", "Email address must be at most 100 characters.");
    if (!EMAIL_RE.test(email)) return await fail("validation", "Please enter a valid email address.");

    // §1.6 lookups (SQL verbatim; GAP-FORM-11: LIMIT 1 without ORDER BY kept).
    const countryRows = await dbSelect(
      "SELECT country_id, country_name FROM country_list WHERE country_id = :country_id AND country_status = 1 LIMIT 1",
      { country_id: countryId },
    );
    const country = countryRows[0];
    if (!country) return await fail("validation", "Invalid country.");

    // CHG-033 Part B: a client mission_id must be one of the city's missions; an empty one
    // keeps the legacy fallback to the city's mission below.
    const cityRows =
      missionId !== ""
        ? await dbSelect(
            "SELECT cl.city_id, cl.city_name, cm.mission_id, cm.country_id FROM city_map cm INNER JOIN city_list cl ON cl.city_id = cm.city_id WHERE cl.city_id = :city_id AND cm.country_id = :country_id AND cm.mission_id = :mission_id LIMIT 1",
            { city_id: cityId, country_id: countryId, mission_id: missionId },
          )
        : await dbSelect(
            "SELECT cl.city_id, cl.city_name, cm.mission_id, cm.country_id FROM city_map cm INNER JOIN city_list cl ON cl.city_id = cm.city_id WHERE cl.city_id = :city_id AND cm.country_id = :country_id LIMIT 1",
            { city_id: cityId, country_id: countryId },
          );
    const city = cityRows[0];
    if (!city) return await fail("validation", "Invalid city.");

    missionId = missionId !== "" ? missionId : phpToString(city.mission_id ?? "");

    const missionRows = await dbSelect(
      "SELECT mission_id, mission_name FROM mission_list WHERE mission_id = :mission_id LIMIT 1",
      { mission_id: missionId },
    );
    const missionName = phpToString(missionRows[0]?.mission_name ?? "");

    const reasonRows = await dbSelect(
      "SELECT rl.reason_id, rl.is_others, rl.reason_code, rl.reason_name FROM reason_list rl INNER JOIN reason_list_map rlm ON rlm.reason_id = rl.reason_id WHERE rl.reason_id = :reason_id AND rl.status = 1 AND rlm.status = 1 AND rlm.country_id = :country_id AND rlm.mission_id = :mission_id LIMIT 1",
      { reason_id: reasonId, country_id: countryId, mission_id: missionId },
    );
    const reason = reasonRows[0];
    if (!reason) return await fail("validation", "Invalid reason.");

    const OTHERS = ["others", "other"];
    const isOthers =
      phpIntval(reason.is_others) === 1 ||
      OTHERS.includes(asciiLower(phpToString(reason.reason_code ?? ""))) ||
      OTHERS.includes(asciiLower(phpToString(reason.reason_name ?? "")));
    // CHG-010 rejected: legacy rule kept.
    if (isOthers && reasonOther === "") return await fail("validation", "Please describe the reason.");

    // §1.7 PII checks on the raw (trimmed, unfiltered) text; CHG-016 counts these.
    const scanCtx = newScanContext(sid, clientIp(req), () =>
      writeErrorLog(req, sid, EP, "rate_limit", RATE_LIMIT_LOG_MESSAGE),
    ); // CHG-035
    const queryScan = await scanPiiNlp(rawQueryText, languageCode, scanCtx);
    if (queryScan.blocked || queryScan.warned) {
      return await fail(
        "pii",
        piiBlockMessage(queryScan) || "Personally Identifiable Information (PII) detected in query text.",
        "err_pii",
        "queryText",
      );
    }
    if (isOthers) {
      const othersScan = await scanPiiNlp(rawReasonOther, languageCode, scanCtx);
      if (othersScan.blocked || othersScan.warned) {
        return await fail(
          "pii",
          piiBlockMessage(othersScan) || "Personally Identifiable Information (PII) detected in others text.",
          "err_pii",
          "othersText",
        );
      }
    }

    // §1.8 replaced by CHG-013 / DEC-028: atomic claim 0 → 2 before the INSERT/ticket call.
    // TODO(GAP-005): confirm form_sessions.status accepts 2 at UAT (DEC-028).
    const claimedRows = await dbExecuteCount(
      "UPDATE form_sessions SET status = 2 WHERE session_id = :session_id AND session_token = :session_token AND mac_id = :mac_id AND status = 0",
      sessionParams(sid, session),
    );
    if (claimedRows < 1) return await fail("session", "This session has already been submitted.");
    claimed = session;

    // §1.9 partner map.
    const mapRows = await dbSelect(
      "SELECT partner_id, skill_id, ticket_url, access_key FROM mission_country_map WHERE country_id = :country_id AND mission_id = :mission_id AND status = 1 LIMIT 1",
      { country_id: countryId, mission_id: missionId },
    );
    const map = mapRows[0];
    const partnerId = phpIntval(map?.partner_id ?? 0);
    const skillId = phpIntval(map?.skill_id ?? 0);
    const ticketUrl = phpTrim(phpToString(map?.ticket_url ?? ""));
    const accessKey = phpTrim(phpToString(map?.access_key ?? "")); // secret: never logged
    const referredUrl = xssFilter(field(fd, "referrer"));

    // CHG-033 Part A: names from the validated rows only.
    const resolvedCountryName = phpToString(country.country_name ?? "");
    const resolvedCityName = phpToString(city.city_name ?? "");
    const resolvedReasonName = phpToString(reason.reason_name ?? "");

    // §1.10 INSERT request_master (27 columns).
    const requestId = await dbInsert(
      `INSERT INTO request_master (mioot_ticket_id, partner_id, skill_id, access_token, captcha_code, ip_address, language_id, request_language_id, preferred_language, mission_id, mission_name, country_id, country_name, city_id, city_name, first_name, last_name, mobile_number, email_id, category_id, category_name, subject, query, referred_url, added_on, submited_on, request_status)
VALUES (:mioot_ticket_id, :partner_id, :skill_id, :access_token, :captcha_code, :ip_address, :language_id, :request_language_id, :preferred_language, :mission_id, :mission_name, :country_id, :country_name, :city_id, :city_name, :first_name, :last_name, :mobile_number, :email_id, :category_id, :category_name, :subject, :query, :referred_url, NOW(), NOW(), 1)`,
      {
        mioot_ticket_id: ticketId,
        partner_id: partnerId,
        skill_id: skillId,
        access_token: session.session_token ?? "",
        captcha_code: captcha,
        ip_address: clientIp(req), // CHG-009
        language_id: resolvedLanguageId,
        request_language_id: resolvedLanguageId,
        preferred_language: resolvedLanguageId,
        mission_id: missionId,
        mission_name: missionName,
        country_id: countryId,
        country_name: resolvedCountryName,
        city_id: cityId,
        city_name: resolvedCityName,
        first_name: firstName,
        last_name: lastName,
        mobile_number: "",
        email_id: email,
        category_id: reasonId,
        category_name: resolvedReasonName,
        subject: isOthers ? `Other - ${reasonOther}` : resolvedReasonName, // CHG-033 Part A (closes GAP-022)
        query: queryText,
        referred_url: referredUrl !== "" ? referredUrl : null,
      },
    );

    // §1.11 ticket message and partner call.
    const categoryName = isOthers ? "Other" : resolvedReasonName;
    const ticketSubject = isOthers ? `Other - ${reasonOther}` : resolvedReasonName;
    const queryRows: Array<[string, unknown]> = [
      ["Mission Name", missionName],
      ["Country Name", resolvedCountryName],
      ["City Name", resolvedCityName],
      ["Category Name", categoryName],
    ];
    if (isOthers) queryRows.push(["Category", reasonOther]);
    const queryMessage = queryMessageTable(queryRows, queryText);

    let partnerTicketId = 0;
    if (accessKey !== "") {
      const r = await createPartnerConsoleTicket(ticketUrl, accessKey, {
        first_name: firstName,
        last_name: lastName,
        email_id: email,
        response_attachments: "",
        response_attachmentsURL: "",
        attachment: false,
        ticket_subject: ticketSubject,
        query_message: queryMessage,
        sme: 1,
        ticket_status: 1,
        team_id: 1,
        ticket_level: 1,
        location_id: 1,
        isUpload: 0,
      });
      // CHG-011 / DEC-027: masked payload stored; response stored as legacy.
      await logTicketApiCall(
        sid,
        phpToString(session.session_token ?? ""),
        requestId,
        maskedTicketPayload(r.request_info),
        r.response ?? r.error ?? "",
      );
      if (r.ok) {
        partnerTicketId = phpIntval(r.ticket_id ?? 0);
        if (partnerTicketId > 0 && requestId !== "") {
          await dbExecute(
            "UPDATE request_master SET ticket_id = :ticket_id, ticket_created_on = NOW() WHERE request_id = :request_id",
            { ticket_id: partnerTicketId, request_id: requestId },
          );
        }
      } else {
        // CHG-026: Node error texts.
        await writeErrorLog(req, sid, EP, "ticket", r.error ?? "Partner ticket was not created.");
      }
    }

    // §1.12 close (status 2 → 1; legacy statement unchanged).
    await dbExecute(
      "UPDATE form_sessions SET status = 1, submitted_on = NOW() WHERE session_id = :session_id AND session_token = :session_token AND mac_id = :mac_id",
      sessionParams(sid, session),
    );
    claimed = null;

    reply(res, {
      status: 1,
      message: "Form submitted successfully.",
      ticket_id: partnerTicketId > 0 ? partnerTicketId : ticketId,
    });
  } catch (err) {
    // CHG-021: every error (incl. type errors) gets the legacy catch branch.
    logServerError(EP, err);
    if (claimed && sessionId !== null) {
      // CHG-013 / DEC-028: failure after the claim → status back to 0.
      try {
        await dbExecute(
          "UPDATE form_sessions SET status = 0 WHERE session_id = :session_id AND session_token = :session_token AND mac_id = :mac_id AND status = 2",
          sessionParams(sessionId, claimed),
        );
      } catch (releaseErr) {
        logServerError(`${EP} claim release`, releaseErr);
      }
    }
    await writeErrorLog(req, sessionId, EP, "exception", "Form submission failed.");
    if (!res.headersSent) reply(res, { status: 0, message: GENERIC_ERROR_MESSAGE });
  }
}
