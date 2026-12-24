// FND-06 GetCountry (appendix §11); fills the CHG-007 store (DEC-018).
import type { Request, Response } from "express";
import type { DbRow } from "../config/db.js";
import { guardIsFrom } from "../services/access.js";
import { writeErrorLog } from "../services/errorLog.js";
import { countriesForMaps, trackingLinksByKey } from "../services/lookups.js";
import { parseReferrerCodes, resolveMissionMaps } from "../services/missionMaps.js";
import { rememberMissionMaps } from "../services/missionStore.js";
import { PhpTypeError, asciiLower, get, phpIntval, phpToString, phpTrimArg } from "../services/phpCompat.js";
import { failEndpoint, reply } from "../services/reply.js";
import { decryptEnvelope } from "../services/session.js";

const EP = "GetCountry";
const NOT_FOUND = "Country and mission combination was not found.";

/** Single distinct map value (raw DB case), else the payload code. */
function singleMapValue(maps: DbRow[], column: string, fallback: string): string {
  const values = [...new Set(maps.map((m) => phpToString(m[column])))];
  return values.length === 1 ? (values[0] ?? "") : fallback;
}

export async function getCountry(req: Request, res: Response): Promise<void> {
  const post: unknown = req.body;
  try {
    const verified = await decryptEnvelope(req, res, post, EP);
    if (!verified) return;
    const { payload, session } = verified;
    if (await guardIsFrom(req, res, payload, session, EP)) return;

    const referrer = phpTrimArg(get(payload, "referrer") ?? "");
    const countryCode = asciiLower(phpTrimArg(get(payload, "country_code") ?? ""));
    const missionCode = asciiLower(phpTrimArg(get(payload, "mission_code") ?? ""));

    const deny = async (reason: string) => {
      await writeErrorLog(req, session.session_id ?? null, EP, "access", reason);
      reply(res, { status: 0, access_denied: 1, message: "Access denied." });
    };

    const maps = await resolveMissionMaps(referrer, countryCode, missionCode);
    if (!maps.length) {
      await deny(NOT_FOUND);
      return;
    }
    // Legacy :29-33 'Partner and skill configuration is missing.' is unreachable
    // (unique maps already require partner/skill); not reproduced.

    const rows = await countriesForMaps(maps);
    if (!rows.length) {
      await deny(NOT_FOUND);
      return;
    }

    const linksByKey = await trackingLinksByKey(rows);
    const countries = rows.map((row) => ({
      ...row,
      language_links: linksByKey.get(`${phpIntval(row.mission_id)}:${phpIntval(row.country_id)}`) ?? [],
    }));

    rememberMissionMaps(phpToString(session.session_id), maps); // CHG-007

    reply(res, {
      status: 1,
      countries,
      country_code: singleMapValue(maps, "country_code", countryCode),
      mission_code: singleMapValue(maps, "mission_code", missionCode),
      language_code: parseReferrerCodes(referrer).language,
    });
  } catch (err) {
    if (err instanceof PhpTypeError) throw err;
    await failEndpoint(req, res, post, EP, "GetCountry failed.", err);
  }
}
