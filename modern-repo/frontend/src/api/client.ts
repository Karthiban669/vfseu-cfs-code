import axios from "axios";

// Single HTTP client for the app (frontend/CLAUDE.md: centralized API access).
// Base URL comes from build-time config (CHG-006); it must end in "/" because endpoint
// paths are relative ("getSession/", ...). Envelope sealing lives in envelope.ts (FND-02).
export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: { "Content-Type": "application/json" },
});
