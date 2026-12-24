// FND-05 getLanguageStrings (appendix §10a). Client language_code and other keys are ignored.
import type { Request, Response } from "express";
import { guardIsFrom } from "../services/access.js";
import { writeErrorLog } from "../services/errorLog.js";
import {
  englishLanguage,
  languageScripts,
  languageStrings,
  languagesForPartnerSkill,
  selectDefaultLanguage,
  stringLanguageIds,
} from "../services/language.js";
import { isOriginOnly, resolveMissionMaps } from "../services/missionMaps.js";
import { PhpTypeError, asciiLower, get, phpIntval, phpToString, phpTrimArg } from "../services/phpCompat.js";
import type { DbRow } from "../config/db.js";
import { failEndpoint, reply } from "../services/reply.js";
import { decryptEnvelope } from "../services/session.js";

const EP = "getLanguageStrings";

export async function getLanguageStrings(req: Request, res: Response): Promise<void> {
  const post: unknown = req.body;
  try {
    const verified = await decryptEnvelope(req, res, post, EP);
    if (!verified) return;
    const { payload, session } = verified;
    if (await guardIsFrom(req, res, payload, session, EP)) return;

    const countryCode = asciiLower(phpTrimArg(get(payload, "country_code") ?? ""));
    const missionCode = asciiLower(phpTrimArg(get(payload, "mission_code") ?? ""));
    const referrer = phpTrimArg(get(payload, "referrer") ?? "");

    const maps = await resolveMissionMaps(referrer, countryCode, missionCode);
    // Uses the payload codes, not the ones re-parsed inside resolveMissionMaps.
    const domainOnly = isOriginOnly(referrer) && (countryCode === "" || missionCode === "");
    const countryRequired: 0 | 1 = domainOnly && maps.length > 1 ? 1 : 0;

    const map = countryRequired ? null : (maps[0] ?? null);
    const partnerId = phpIntval(map?.partner_id ?? 0);
    const skillId = phpIntval(map?.skill_id ?? 0);
    // Legacy :26-31 backfill of country/mission codes is dead code (values unused); not reproduced.

    let languages: DbRow[] = [];
    if (countryRequired) languages = await englishLanguage();
    else if (partnerId > 0 && skillId > 0) languages = await languagesForPartnerSkill(partnerId, skillId);

    if (!languages.length) {
      await writeErrorLog(req, session.session_id ?? null, EP, "config", "No language configured for the mission map.");
      reply(res, {
        status: 0,
        no_language_configured: 1,
        error_code: "err_no_language_configured",
        message: "Invalid Request",
      });
      return;
    }

    const { selected, locked } = selectDefaultLanguage(languages, referrer);
    const languageCode = phpToString(selected.language_code);
    if (locked) languages = [selected];

    const ids = await stringLanguageIds(languages);
    const strings = await languageStrings(ids);
    const scripts = await languageScripts(ids);

    reply(res, {
      status: 1,
      default_language_code: languageCode,
      language_locked: locked,
      country_required: countryRequired,
      language_list: languages,
      language_strings: strings,
      language_scripts: scripts,
    });
  } catch (err) {
    if (err instanceof PhpTypeError) throw err;
    await failEndpoint(req, res, post, EP, "getLanguageStrings failed.", err);
  }
}
