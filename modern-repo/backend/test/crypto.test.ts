// FND-02 envelope crypto (FND appendix §5): ECDH P-256 → HKDF-SHA256 (salt = session_id,
// info "cfs.session.v2", 16 bytes) → AES-128-GCM with AAD = session_id; CHG-002 / DEC-020
// session key wrap. The "client" side here is derived independently, as the browser does.
import assert from "node:assert/strict";
import { createCipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import { describe, it } from "node:test";
import {
  base64DecodeStrict,
  ecdhSessionKey,
  hashEquals,
  openGCM,
  sealGCM,
  sessionKey,
  wrapSessionKey,
} from "../src/services/crypto.js";

const SID = "synthetic-session-0001";

function clientHandshake() {
  const client = createECDH("prime256v1");
  client.generateKeys();
  const server = ecdhSessionKey(client.getPublicKey().toString("base64"), SID);
  assert.ok(server, "server accepted the client key");
  const shared = client.computeSecret(Buffer.from(server.serverPub, "base64"));
  const clientKey = Buffer.from(hkdfSync("sha256", shared, Buffer.from(SID, "latin1"), "cfs.session.v2", 16));
  return { serverKey: server.key, clientKey };
}

/** Browser-side seal: base64(iv12 || ciphertext || tag16), AAD = session_id. */
function clientSeal(plain: string, key: Buffer, aad: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-128-gcm", key, iv, { authTagLength: 16 });
  c.setAAD(Buffer.from(aad, "latin1"));
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([iv, ct, c.getAuthTag()]).toString("base64");
}

describe("ECDH + HKDF session key", () => {
  it("derives the same 16-byte key on both sides", () => {
    const { serverKey, clientKey } = clientHandshake();
    assert.equal(serverKey.length, 16);
    assert.ok(serverKey.equals(clientKey));
  });

  it("rejects a client key that is not an uncompressed P-256 point", () => {
    assert.equal(ecdhSessionKey(Buffer.alloc(65).toString("base64"), SID), null); // first byte not 0x04
    const offCurve = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]);
    assert.equal(ecdhSessionKey(offCurve.toString("base64"), SID), null);
    assert.equal(ecdhSessionKey("not base64 !", SID), null);
  });
});

describe("AES-128-GCM envelope", () => {
  it("opens what the client sealed, and the client can open what the server sealed", () => {
    const { serverKey, clientKey } = clientHandshake();
    const fromClient = openGCM(clientSeal('{"a":"ü"}', clientKey, SID), serverKey, SID);
    assert.equal(fromClient?.toString("utf8"), '{"a":"ü"}');
    const fromServer = openGCM(sealGCM("reply", serverKey, SID), clientKey, SID);
    assert.equal(fromServer?.toString("utf8"), "reply");
  });

  it("fails on a different session id (AAD), key or tampered data", () => {
    const { serverKey } = clientHandshake();
    const blob = sealGCM("secret", serverKey, SID);
    assert.equal(openGCM(blob, serverKey, "other-session"), null);
    assert.equal(openGCM(blob, randomBytes(16), SID), null);
    const raw = Buffer.from(blob, "base64");
    raw[20] = (raw[20] ?? 0) ^ 1;
    assert.equal(openGCM(raw.toString("base64"), serverKey, SID), null);
    assert.equal(openGCM("short", serverKey, SID), null);
  });

  it("uses a fresh IV for every seal", () => {
    const key = randomBytes(16);
    assert.notEqual(sealGCM("same", key, SID), sealGCM("same", key, SID));
  });
});

describe("session key wrap (CHG-002, DEC-020)", () => {
  it("wraps as 32 lowercase hex characters and unwraps to the same key", () => {
    const key = randomBytes(16);
    const wrapped = wrapSessionKey(key);
    assert.match(wrapped, /^[0-9a-f]{32}$/);
    assert.ok(sessionKey({ encrypt_key: wrapped })?.equals(key));
  });

  it("refuses stored values of the wrong shape", () => {
    assert.equal(sessionKey({ encrypt_key: "ABCDEF" }), null);
    assert.equal(sessionKey({ encrypt_key: "z".repeat(32) }), null);
    assert.equal(sessionKey({}), null);
  });
});

describe("helpers", () => {
  it("decodes strict base64 only", () => {
    assert.equal(base64DecodeStrict("aGVsbG8=")?.toString(), "hello");
    assert.equal(base64DecodeStrict("aGVs bG8=!"), null);
  });

  it("compares strings without short-circuit semantics changing the result", () => {
    assert.equal(hashEquals("abc", "abc"), true);
    assert.equal(hashEquals("abc", "abd"), false);
    assert.equal(hashEquals("abc", "ab"), false);
  });
});
