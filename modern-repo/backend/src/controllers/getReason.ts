// FND-08 getReason (appendix §9e) with CHG-007 (DEC-018).
import type { Request, Response } from "express";
import { writeErrorLog } from "../services/errorLog.js";
import { reasonsFor } from "../services/lookups.js";
import { checkResolvedMission } from "../services/missionStore.js";
import { PhpTypeError, get, phpToString, phpTrimArg } from "../services/phpCompat.js";
import { failEndpoint, reply } from "../services/reply.js";
import { decryptEnvelope } from "../services/session.js";

const EP = "getReason";
const SELECT_COUNTRY = { status: 0, message: "Please select a country." };
const SELECT_CITY = { status: 0, message: "Please select a city." };

export async function getReason(req: Request, res: Response): Promise<void> {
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
    if (missionId === "") {
      await writeErrorLog(req, session.session_id ?? null, EP, "validation", "mission_id missing.");
      reply(res, SELECT_CITY);
      return;
    }

    // CHG-007: country mismatch → country message, pair mismatch → city message. Not logged.
    const check = checkResolvedMission(phpToString(session.session_id), countryId, missionId);
    if (check !== "ok") {
      reply(res, check === "country" ? SELECT_COUNTRY : SELECT_CITY);
      return;
    }

    const reasons = await reasonsFor(countryId, missionId);
    reply(res, { status: 1, reasons });
  } catch (err) {
    if (err instanceof PhpTypeError) throw err;
    await failEndpoint(req, res, post, EP, "getReason failed.", err);
  }
}
