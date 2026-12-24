// FND-04 captcha code, storage and image (appendix §9b; CHG-003, CHG-022, DEC-022).
import { randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dbExecute, type DbRow } from "../config/db.js";

type CanvasModule = typeof import("@napi-rs/canvas");

const CAPTCHA_CHARS = "bcdfghjkmnpqrstvwxyz23456789";
const CAPTCHA_LENGTH = 6;
const WIDTH = 200;
const HEIGHT = 70;
const INK = "#142864"; // rgb(20,40,100)
// CHG-022: Liberation Serif Bold replaces monofont.ttf (file present; GAP-026 resolved).
const FONT_PATH = fileURLToPath(new URL("../../assets/fonts/LiberationSerif-Bold.ttf", import.meta.url));
const FONT_FAMILY = "CFSCaptchaSerif";
const FONT_PX = 52; // (int)(70*0.56) = 39 pt at GD's 96 dpi

let canvasModule: Promise<CanvasModule | null> | null = null;
let fontRegistered = false;

/** Legacy function_exists('imagecreate'): null when the image library cannot load. */
export function loadCanvas(): Promise<CanvasModule | null> {
  canvasModule ??= import("@napi-rs/canvas").then(
    (m) => ((m as unknown as { default?: CanvasModule }).default ?? m) as CanvasModule,
    () => null,
  );
  return canvasModule;
}

/** CHG-003: CSPRNG, same 28-char set and length. */
export function generateCaptchaCode(): string {
  let code = "";
  for (let i = 0; i < CAPTCHA_LENGTH; i++) code += CAPTCHA_CHARS.charAt(randomInt(0, CAPTCHA_CHARS.length));
  return code;
}

/** Overwrites captcha_code on the verified session row. */
export async function storeCaptchaCode(session: DbRow, code: string): Promise<true> {
  return dbExecute(
    "UPDATE form_sessions SET captcha_code = :captcha_code WHERE session_id = :session_id AND session_token = :session_token AND mac_id = :mac_id AND status = 0",
    {
      captcha_code: code,
      session_id: session.session_id,
      session_token: session.session_token,
      mac_id: session.mac_id ?? "",
    },
  );
}

/** Legacy file_exists + function_exists('imagettftext'). */
function captchaFont(lib: CanvasModule): boolean {
  if (fontRegistered) return true;
  if (!existsSync(FONT_PATH)) return false;
  fontRegistered = Boolean(lib.GlobalFonts.registerFromPath(FONT_PATH, FONT_FAMILY));
  return fontRegistered;
}

/**
 * cfs_create_captcha_image(): 200x70 JPEG q92. Like GD, drawing failures do not throw;
 * they give an empty result (the 'image' error branch).
 */
export async function renderCaptchaImage(lib: CanvasModule, code: string): Promise<Buffer> {
  try {
    const canvas = lib.createCanvas(WIDTH, HEIGHT);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = INK;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;

    // 50 filled ellipses, 2x3, centre inclusive bounds, x drawn first.
    for (let i = 0; i < 50; i++) {
      const x = randomInt(0, WIDTH + 1);
      const y = randomInt(0, HEIGHT + 1);
      ctx.beginPath();
      ctx.ellipse(x, y, 1, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // 18 one-pixel lines; +0.5 puts them on pixel centres like GD.
    for (let i = 0; i < 18; i++) {
      const x1 = randomInt(0, WIDTH + 1);
      const y1 = randomInt(0, HEIGHT + 1);
      const x2 = randomInt(0, WIDTH + 1);
      const y2 = randomInt(0, HEIGHT + 1);
      ctx.beginPath();
      ctx.moveTo(x1 + 0.5, y1 + 0.5);
      ctx.lineTo(x2 + 0.5, y2 + 0.5);
      ctx.stroke();
    }

    if (captchaFont(lib)) {
      // imagettfbbox centring; y is the baseline.
      ctx.font = `bold ${FONT_PX}px ${FONT_FAMILY}`;
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      const m = ctx.measureText(code);
      const textW = Math.abs(m.actualBoundingBoxRight + m.actualBoundingBoxLeft);
      const textH = Math.abs(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
      const x = Math.trunc((WIDTH - textW) / 2);
      const y = Math.trunc((HEIGHT + textH) / 2) - 4;
      ctx.fillText(code, Math.max(4, x), y);
    } else {
      // Legacy imagestring(img, 5, 20, 25, ...) fallback. GD's built-in 9x15 bitmap font has
      // no canvas equivalent: approximated with a 15px system monospace font in 9px cells.
      // Not covered by a CHG/DEC; runs only if the font file is missing. Renders no text if
      // the host has no monospace font.
      ctx.font = "15px monospace";
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      for (let i = 0; i < code.length; i++) ctx.fillText(code.charAt(i), 20 + 9 * i, 25);
    }

    return await canvas.encode("jpeg", 92);
  } catch {
    return Buffer.alloc(0);
  }
}
