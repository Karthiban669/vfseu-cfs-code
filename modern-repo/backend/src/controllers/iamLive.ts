// FND-03 IamLive (appendix §9c). No DB write: the session is not extended.
import type { Request, Response } from "express";
import { PhpTypeError } from "../services/phpCompat.js";
import { SESSION_EXPIRED_MESSAGE, failEndpoint, reply } from "../services/reply.js";
import { decryptEnvelope } from "../services/session.js";

const EP = "IamLive";

export async function iamLive(req: Request, res: Response): Promise<void> {
  const post: unknown = req.body;
  try {
    const verified = await decryptEnvelope(req, res, post, EP);
    if (!verified) return;
    reply(res, { status: 1, alive: 1 });
  } catch (err) {
    if (err instanceof PhpTypeError) throw err;
    await failEndpoint(req, res, post, EP, "IamLive failed.", err, {
      status: 0,
      session_expired: 1,
      message: SESSION_EXPIRED_MESSAGE,
    });
  }
}
