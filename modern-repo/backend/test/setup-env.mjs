// Synthetic configuration for unit tests, loaded before any test module (see the "test"
// script). Tests never read .env, never connect to a database and never call a provider.
// config/env.ts requires these at import time; creating the mysql2 pool does not connect.
const synthetic = {
  APP_ENV: "test",
  PORT: "0",
  API_BASE_PATH: "/test/api",
  ALLOWED_ORIGINS: "https://form.example.test",
  // 32 synthetic bytes as 64 hex characters (not a real secret).
  SESSION_KEY_WRAP_SECRET: "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff",
  // Requests come from loopback; trusting it lets tests set X-Forwarded-For (CHG-035).
  TRUSTED_PROXIES: "loopback",
  DB_HOST: "db.invalid",
  DB_NAME: "test",
  DB_USER: "test",
  DB_PASSWORD: "test",
};
for (const [k, v] of Object.entries(synthetic)) process.env[k] = v;
