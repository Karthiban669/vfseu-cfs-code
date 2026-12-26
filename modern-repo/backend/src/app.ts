import express from "express";
import { env } from "./config/env.js";
import { apiRouter } from "./routes/index.js";
import { setSecurityHeaders } from "./middleware/cors.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { sendJson } from "./services/reply.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  // Trust X-Forwarded-For only from configured proxies (CHG-009).
  app.set("trust proxy", env.trustedProxies.length ? env.trustedProxies : false);

  // Ops liveness check with no error details (allowed by CHG-015). Platform contract
  // (deploy/app.yml): app name and build SHA come from APP_NAME / APP_SHA set at deploy time;
  // no DB probe.
  app.get("/health", (req, res) => {
    setSecurityHeaders(req, res); // CHG-032
    res.json({ status: "ok", app: env.appName, sha: env.appSha });
  });

  // No global body parser: legacy reads the body after the CORS and host checks and
  // never rejects malformed JSON, so each endpoint route reads it (middleware/readJsonBody).
  app.use(env.apiBasePath, apiRouter);
  // CHG-032: unknown paths get the security headers and a short JSON 404 instead of
  // Express's default HTML page.
  app.use((req, res) => {
    setSecurityHeaders(req, res);
    sendJson(res, { status: 0, message: "Not found." }, 404);
  });
  app.use(errorHandler);
  return app;
}
