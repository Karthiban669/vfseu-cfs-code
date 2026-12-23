import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Base path differs per environment (UAT /vfseu_mioot/forms/CFS/, production /forms/CFS/ per DEC-010),
// so it comes from VITE_BASE_PATH rather than being hard-coded (CHG-006).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    base: env.VITE_BASE_PATH || "/",
    plugins: [react()],
  };
});
