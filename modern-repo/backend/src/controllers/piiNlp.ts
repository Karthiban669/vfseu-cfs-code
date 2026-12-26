// FORM-04 pii-nlp (FORM appendix §3) with CHG-016 (DEC-030) and CHG-020 (DEC-029).
import type { Request, Response } from "express";
import { clientIp } from "../services/clientIp.js";
import { writeErrorLog } from "../services/errorLog.js";
import { RATE_LIMIT_LOG_MESSAGE } from "../services/ipRateLimit.js";
import { PhpTypeError, asciiLower, get, phpToString, phpTrimArg } from "../services/phpCompat.js";
import { newScanContext, scanPiiNlp } from "../services/pii/scanPii.js";
import { failEndpoint, reply } from "../services/reply.js";
import { decryptEnvelope } from "../services/session.js";

const EP = "pii-nlp";
const FIELDS = ["othersText", "queryText"];
const TEXT_MAX_CHARS = 2000; // CHG-020 / DEC-029

export async function piiNlp(req: Request, res: Response): Promise<void> {
  const post: unknown = req.body;
  try {
    const verified = await decryptEnvelope(req, res, post, EP);
    if (!verified) return;
    const { payload, session } = verified;
    const sessionId = phpToString(session.session_id);

    const field = phpTrimArg(get(payload, "field") ?? ""); // array → TypeError (CHG-024 handler)
    if (!FIELDS.includes(field)) {
      await writeErrorLog(req, session.session_id ?? null, EP, "validation", "Invalid field.");
      reply(res, { status: 0, message: "Invalid field." });
      return;
    }

    const rawText = get(payload, "text");
    const text = typeof rawText === "string" ? rawText : ""; // not trimmed, not filtered
    let languageCode = asciiLower(phpTrimArg(get(payload, "language_code") ?? "en"));
    if (languageCode === "") languageCode = "en";

    // CHG-020 / DEC-029; reply shape per DEC-032 (submit's shape plus the field name).
    if ([...text].length > TEXT_MAX_CHARS) {
      const message = "Please enter no more than 2000 characters.";
      await writeErrorLog(req, session.session_id ?? null, EP, "validation", message);
      reply(res, { status: 0, message, error_code: "err_query_length", field });
      return;
    }

    const scanCtx = newScanContext(sessionId, clientIp(req), () =>
      writeErrorLog(req, sessionId, EP, "rate_limit", RATE_LIMIT_LOG_MESSAGE),
    ); // CHG-035
    const scan = await scanPiiNlp(text, languageCode, scanCtx);
    reply(res, {
      status: 1,
      field,
      blocked: scan.blocked,
      warned: scan.warned,
      message: scan.message,
      warning: scan.warning,
      types: scan.types,
      labels: scan.labels,
      highlights: scan.highlights,
      nlpReady: scan.nlpReady,
    });
  } catch (err) {
    if (err instanceof PhpTypeError) throw err; // legacy TypeError escapes catch (Exception)
    await failEndpoint(req, res, post, EP, "PII NLP validate failed.", err);
  }
}
