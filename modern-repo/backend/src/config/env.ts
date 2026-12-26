// Reads configuration from the environment. Values come from the secret store /
// .env (git-ignored); nothing secret has a default here.
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Backend package root (works from src/config and dist/config).
const BACKEND_ROOT = fileURLToPath(new URL("../../", import.meta.url));

// FORM-05, DEC-014/DEC-025: local NER model directory; relative paths resolve against the
// backend package root. Default is the DEC-025 location.
function modelDir(): string {
  const value = process.env.PII_MODEL_DIR || "assets/models";
  return isAbsolute(value) ? value : resolve(BACKEND_ROOT, value);
}

function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

function list(name: string): string[] {
  return (process.env[name] ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

// CHG-002 / DEC-020: AES-256 wrap key, 32 bytes given as 64 hex characters.
function hexKey(name: string, bytes: number): Buffer {
  const value = required(name);
  if (!new RegExp(`^[0-9a-fA-F]{${bytes * 2}}$`).test(value)) {
    throw new Error(`Invalid environment variable ${name}: expected ${bytes * 2} hex characters`);
  }
  return Buffer.from(value, "hex");
}

// CHG-034: partner certificate verification; on unless explicitly "false".
function partnerTlsVerify(): boolean {
  const value = (process.env.PARTNER_TLS_VERIFY ?? "").trim().toLowerCase();
  if (value === "" || value === "true") return true;
  if (value === "false") return false;
  throw new Error('Invalid environment variable PARTNER_TLS_VERIFY: expected "true" or "false"');
}

export const env = {
  appEnv: required("APP_ENV"),
  port: Number(required("PORT")),
  // Platform health contract (deploy/app.yml); set by the deploy pipeline, empty locally.
  appName: process.env.APP_NAME ?? "",
  appSha: process.env.APP_SHA ?? "",
  apiBasePath: required("API_BASE_PATH"),
  allowedOrigins: list("ALLOWED_ORIGINS"),
  trustedProxies: list("TRUSTED_PROXIES"),
  sessionKeyWrapKey: hexKey("SESSION_KEY_WRAP_SECRET", 32),
  partnerTlsVerify: partnerTlsVerify(),
  // PII_NER_MODEL, PII_NLP_MIN_SCORE and PII_NLP_TITLE_LOC_MIN_SCORE are read directly by
  // the copied pii-guard modules at import time (DEC-011, DEC-024).
  piiModelDir: modelDir(),
  db: {
    host: required("DB_HOST"),
    port: Number(process.env.DB_PORT || 3306),
    database: required("DB_NAME"),
    user: required("DB_USER"),
    password: required("DB_PASSWORD"),
  },
};
