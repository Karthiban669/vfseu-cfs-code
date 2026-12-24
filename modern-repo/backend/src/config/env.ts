// Reads configuration from the environment. Values come from the secret store /
// .env (git-ignored); nothing secret has a default here.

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

export const env = {
  appEnv: required("APP_ENV"),
  port: Number(required("PORT")),
  apiBasePath: required("API_BASE_PATH"),
  allowedOrigins: list("ALLOWED_ORIGINS"),
  trustedProxies: list("TRUSTED_PROXIES"),
  sessionKeyWrapKey: hexKey("SESSION_KEY_WRAP_SECRET", 32),
  // FND-01 is_from guard allow-list (legacy const CFS_IS_FROM_ALLOWED_IPS); exact string match.
  isFromAllowedIps: list("CFS_IS_FROM_ALLOWED_IPS"),
  db: {
    host: required("DB_HOST"),
    port: Number(process.env.DB_PORT || 3306),
    database: required("DB_NAME"),
    user: required("DB_USER"),
    password: required("DB_PASSWORD"),
  },
};
