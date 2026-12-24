// FND-04 getCaptcha (appendix §9b).
import type { Request, Response } from "express";
import { generateCaptchaCode, loadCanvas, renderCaptchaImage, storeCaptchaCode } from "../services/captcha.js";
import { writeErrorLog } from "../services/errorLog.js";
import { PhpTypeError } from "../services/phpCompat.js";
import { failEndpoint, reply, sendJson } from "../services/reply.js";
import { decryptEnvelope } from "../services/session.js";

const EP = "getCaptcha";

export async function getCaptcha(req: Request, res: Response): Promise<void> {
  const post: unknown = req.body;
  const canvas = await loadCanvas();
  if (!canvas) {
    sendJson(res, { status: 0, message: "Captcha is unavailable." });
    return;
  }
  try {
    const verified = await decryptEnvelope(req, res, post, EP);
    if (!verified) return;

    const code = generateCaptchaCode();
    await storeCaptchaCode(verified.session, code);
    // Legacy 'update' / 'Unable to store captcha.' branch is unreachable under DEC-005
    // (DBQuery returns true for any UPDATE, FND-A14); not reproduced.

    const image = await renderCaptchaImage(canvas, code);
    if (image.length === 0) {
      await writeErrorLog(req, verified.session.session_id ?? null, EP, "image", "Unable to render captcha.");
      reply(res, { status: 0, message: "Unable to create captcha." });
      return;
    }
    reply(res, { status: 1, captcha_image: `data:image/jpeg;base64,${image.toString("base64")}` });
  } catch (err) {
    if (err instanceof PhpTypeError) throw err;
    await failEndpoint(req, res, post, EP, "getCaptcha failed.", err);
  }
}
