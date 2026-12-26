// Starts the real Express app on a random local port with the fake DB, plus a local stub of
// the partner ticket API. Nothing leaves 127.0.0.1.
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/db.js";
import { resetIpLimits } from "../../src/services/ipRateLimit.js";
import { useServer } from "./client.js";
import { db, installFakeDb } from "./fakeDb.js";

export const PARTNER_TICKET_ID = 987654;
export const SYNTHETIC_ACCESS_KEY = "synthetic-partner-key";

export const partner = {
  /** Decoded `ticketinfo` JSON of each call the stub received. */
  calls: [] as Record<string, unknown>[],
  paths: [] as string[],
  url: "",
  /** When set, the stub answers 307 with this Location instead of a ticket (CHG-034). */
  redirectTo: null as string | null,
};

let app: Server;
let stub: Server;

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}

const listen = (s: Server): Promise<void> => new Promise((r) => s.listen(0, "127.0.0.1", () => r()));

export async function startHarness(): Promise<void> {
  installFakeDb();
  stub = createServer((req, res) => {
    void readBody(req).then((body) => {
      partner.paths.push(req.url ?? "");
      if (partner.redirectTo) {
        res.statusCode = 307;
        res.setHeader("Location", partner.redirectTo);
        res.end();
        return;
      }
      const info = new URLSearchParams(body).get("ticketinfo") ?? "{}";
      partner.calls.push(JSON.parse(info) as Record<string, unknown>);
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ status: 1, ticket_id: PARTNER_TICKET_ID }));
    });
  });
  await listen(stub);
  partner.url = `http://127.0.0.1:${(stub.address() as AddressInfo).port}/api`;

  app = createApp().listen(0, "127.0.0.1");
  await new Promise<void>((r) => app.once("listening", () => r()));
  useServer(app);
}

/** Fresh fake data before each test; partner configured by default. */
export function resetState(): void {
  db.reset();
  partner.calls = [];
  partner.paths = [];
  partner.redirectTo = null;
  resetIpLimits();
  db.partnerMap = { partner_id: 5, skill_id: 6, ticket_url: partner.url, access_key: SYNTHETIC_ACCESS_KEY };
}

export async function stopHarness(): Promise<void> {
  for (const s of [app, stub]) {
    s.closeAllConnections();
    await new Promise<void>((r) => s.close(() => r()));
  }
  await pool.end();
}
