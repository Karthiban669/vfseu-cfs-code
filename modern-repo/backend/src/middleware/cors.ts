// FND-01 legacy cors.php, in its exact order (appendix §1); CHG-004 applied.
import type { Request, RequestHandler, Response } from "express";
import { env } from "../config/env.js";
import { asciiLower } from "../services/phpCompat.js";
import { sendJson } from "../services/reply.js";

const ALLOW_METHODS = "GET, POST, OPTIONS";
const ALLOW_HEADERS = "Content-Type, Authorization, X-Requested-With";

export const corsAndSecurityHeaders: RequestHandler = (req, res, next) => {
  // Content-Length together with Transfer-Encoding.
  if (req.headers["content-length"] !== undefined && req.headers["transfer-encoding"] !== undefined) {
    res.status(400);
    res.setHeader("Content-Type", "text/plain");
    res.end("Bad Request");
    return;
  }

  const origin = req.headers.origin;
  if (origin !== undefined) {
    if (env.allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", ALLOW_METHODS);
      res.setHeader("Access-Control-Allow-Headers", ALLOW_HEADERS);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Vary", "Origin");

      if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
      }
      if (["POST", "PUT", "PATCH"].includes(req.method)) {
        const ct = req.headers["content-type"] ?? "";
        if (ct !== "" && !asciiLower(ct).startsWith("application/json")) {
          sendJson(res, { error: "Unsupported Media Type. Expected application/json" }, 415);
          return;
        }
      }
    } else {
      // CHG-004: no Access-Control-Allow-Origin for a disallowed origin; same 403 body.
      res.setHeader("Access-Control-Allow-Methods", ALLOW_METHODS);
      res.setHeader("Access-Control-Allow-Headers", ALLOW_HEADERS);
      res.setHeader("Vary", "Origin");
      sendJson(
        res,
        { status: 0, access_denied: 1, message: "Access denied.", error: "Forbidden - Origin not allowed" },
        403,
      );
      return;
    }
  }

  setSecurityHeaders(req, res);
  next();
};

/**
 * Legacy cors.php security headers. Also used by /health and the 404 handler (CHG-032),
 * so every answer outside the endpoint pipeline carries them too.
 */
export function setSecurityHeaders(req: Request, res: Response): void {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self';",
  );
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "interest-cohort=(), camera=(), microphone=(), geolocation=()");
  // HTTPS from req.secure (trust proxy, CHG-009; GAP-FND-6 settlement).
  if (req.secure) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  }
}
