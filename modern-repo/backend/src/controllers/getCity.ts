// FND-07 GetCity (appendix §9d) with CHG-007 (DEC-018).
import type { Request, Response } from "express";
import { writeErrorLog } from "../services/errorLog.js";
import { citiesFor } from "../services/lookups.js";
import { checkResolvedMission } from "../services/missionStore.js";
import { PhpTypeError, get, phpToString, phpTrimArg } from "../services/phpCompat.js";
import { failEndpoint, reply } from "../services/reply.js";
import { decryptEnvelope } from "../services/session.js";

const EP = "GetCity";
const SELECT_COUNTRY = { status: 0, message: "Please select a country." };

export async function getCity(req: Request, res: Response): Promise<void> {
  const post: unknown = req.body;
  try {
    const verified = await decryptEnvelope(req, res, post, EP);
    if (!verified) return;
    const { payload, session } = verified;

    const countryId = phpTrimArg(get(payload, "country_id") ?? "");
    const missionId = phpTrimArg(get(payload, "mission_id") ?? "");

    if (countryId === "") {
      await writeErrorLog(req, session.session_id ?? null, EP, "validation", "country_id missing.");
      reply(res, SELECT_COUNTRY);
      return;
    }

    // CHG-007: IDs must belong to the maps GetCountry resolved for this session.
    // GetCity has only the country message; any mismatch uses it. Not logged (no evidence for a log).
    if (checkResolvedMission(phpToString(session.session_id), countryId, missionId) !== "ok") {
      reply(res, SELECT_COUNTRY);
      return;
    }

    const cities = await citiesFor(countryId, missionId);
    reply(res, { status: 1, cities });
  } catch (err) {
    if (err instanceof PhpTypeError) throw err;
    await failEndpoint(req, res, post, EP, "GetCity failed.", err);
  }
}
