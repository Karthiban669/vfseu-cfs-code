import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Base path and API URL come from env (CHG-006, DEC-023): the app is served under
// VITE_BASE_PATH and calls the API on the same host via the relative VITE_API_BASE_URL.
// In local dev, Vite forwards that API path to VITE_DEV_API_TARGET (the backend).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const apiPath = env.VITE_API_BASE_URL || "";
  const proxy =
    env.VITE_DEV_API_TARGET && apiPath.startsWith("/")
      ? { [apiPath]: { target: env.VITE_DEV_API_TARGET, changeOrigin: false } }
      : undefined;
  return {
    base: env.VITE_BASE_PATH || "/",
    plugins: [react()],
    server: { proxy },
  };
});
