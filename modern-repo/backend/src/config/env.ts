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

export const env = {
  appEnv: required("APP_ENV"),
  port: Number(required("PORT")),
  apiBasePath: required("API_BASE_PATH"),
  allowedOrigins: list("ALLOWED_ORIGINS"),
  trustedProxies: list("TRUSTED_PROXIES"),
  db: {
    host: required("DB_HOST"),
    port: Number(process.env.DB_PORT || 3306),
    database: required("DB_NAME"),
    user: required("DB_USER"),
    password: required("DB_PASSWORD"),
  },
};
