import type { ErrorRequestHandler } from "express";
import { logServerError } from "../services/errorLog.js";

// Last-resort handler: never send error details to the client. CHG-024: legacy uncaught
// errors (DB connect, allowed_networks query, PHP TypeErrors) get the generic JSON reply
// with HTTP 200 and no error_log row; the server log carries only the error name/code.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  logServerError("unhandled", err);
  if (res.headersSent) return;
  res.status(200).json({ status: 0, message: "Something went wrong. Please try again later." });
};
