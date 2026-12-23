import type { ErrorRequestHandler } from "express";

// Last-resort handler: never send error details to the client (CHG-001, CHG-021).
// Uses the legacy generic message. Logging is added with the logging work.
export const errorHandler: ErrorRequestHandler = (_err, _req, res, _next) => {
  if (res.headersSent) return;
  res.status(200).json({ status: 0, message: "Something went wrong. Please try again later." });
};
