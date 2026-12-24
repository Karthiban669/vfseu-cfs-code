// FND-01 enforceAllowedHost (appendix §2): every endpoint, before the body is read.
// A DB error here goes to the generic error handler (legacy: uncaught; GAP-FND-6 settlement).
import type { RequestHandler } from "express";
import { isAllowedHost } from "../services/access.js";
import { writeErrorLog } from "../services/errorLog.js";
import { sendJson } from "../services/reply.js";

export function hostAllowList(endpoint: string): RequestHandler {
  return (req, res, next) => {
    isAllowedHost(req)
      .then(async (allowed) => {
        if (allowed) {
          next();
          return;
        }
        await writeErrorLog(req, null, endpoint, "host", "Request host is not allowed.");
        sendJson(res, { status: 0, access_denied: 1, message: "Access denied." }, 403);
      })
      .catch(next);
  };
}
