import type { ErrorRequestHandler } from "express";
import { logServerError } from "../services/errorLog.js";

// Last-resort handler: never send error details to the client (CHG-001, CHG-021).
// Legacy uncaught errors (DB connect, allowed_networks query, PHP TypeErrors) land here
// (GAP-FND-6 settlement); the server log carries only the error name/code.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  logServerError("unhandled", err);
  if (res.headersSent) return;
  res.status(200).json({ status: 0, message: "Something went wrong. Please try again later." });
};
