// FND-02 getSession (appendix §9a). All replies plaintext; catches everything (Throwable).
// No is_from guard. Per-IP limit from CHG-035 (supersedes the CHG-005 rejection).
import type { Request, Response } from "express";
import { clientIp } from "../services/clientIp.js";
import { RATE_LIMIT_LOG_MESSAGE, consumeIpLimit } from "../services/ipRateLimit.js";
import { ecdhSessionKey, generateRandomString, sealGCM, wrapSessionKey } from "../services/crypto.js";
import { logServerError, writeErrorLog } from "../services/errorLog.js";
import { get, phpJsonEncode } from "../services/phpCompat.js";
import { GENERIC_ERROR_MESSAGE, sendJson } from "../services/reply.js";
import { insertSession, normalizeMacId } from "../services/session.js";

const EP = "getSession";
const UNABLE = { status: 0, message: "Unable to start session." };

export async function getSession(req: Request, res: Response): Promise<void> {
  const post: unknown = req.body;
  try {
    // CHG-035: before any key generation or DB write; existing failure reply.
    const limit = consumeIpLimit("getSession", clientIp(req));
    if (!limit.allowed) {
      if (limit.firstRefusal) await writeErrorLog(req, null, EP, "rate_limit", RATE_LIMIT_LOG_MESSAGE);
      sendJson(res, UNABLE);
      return;
    }

    const macId = normalizeMacId(get(post, "mac_id") ?? "");
    if (macId === "") {
      await writeErrorLog(req, null, EP, "validation", "mac_id missing.");
      sendJson(res, UNABLE);
      return;
    }

    const sessionId = generateRandomString(32);
    const sessionToken = generateRandomString(32);

    const handshake = ecdhSessionKey(get(post, "client_pub") ?? "", sessionId);
    if (!handshake) {
      await writeErrorLog(req, null, EP, "validation", "Invalid client public key.");
      sendJson(res, UNABLE);
      return;
    }

    // CHG-002 / DEC-020: wrapped key in both encrypt_key and decrypt_key.
    await insertSession(req, { sessionId, sessionToken, macId, storedKey: wrapSessionKey(handshake.key) });

    sendJson(res, {
      status: 1,
      session_id: sessionId,
      server_pub: handshake.serverPub,
      enc_data: sealGCM(phpJsonEncode({ session_token: sessionToken }), handshake.key, sessionId),
    });
  } catch (err) {
    logServerError(EP, err);
    await writeErrorLog(req, null, EP, "exception", "Session create failed.");
    sendJson(res, { status: 0, message: GENERIC_ERROR_MESSAGE });
  }
}
