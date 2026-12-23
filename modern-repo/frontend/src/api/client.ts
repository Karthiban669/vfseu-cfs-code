import axios from "axios";

// Single HTTP client for the app (frontend/CLAUDE.md: centralized API access).
// Base URL comes from build-time config (CHG-006). The encrypted envelope
// (session_id + enc_data, flows/FND-foundation.md §6) is added when FND-02 is implemented.
export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: { "Content-Type": "application/json" },
});
