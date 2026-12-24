// FND-02 crypto, byte-compatible with legacy commonFns.php (appendix §4, §5).
import {
  createCipheriv,
  createDecipheriv,
  createECDH,
  createPublicKey,
  hkdfSync,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { env } from "../config/env.js";
import { phpToString } from "./phpCompat.js";
import type { DbRow } from "../config/db.js";

const HKDF_INFO = "cfs.session.v2";
const GCM_KEY_BYTES = 16;
const GCM_IV_BYTES = 12;
const GCM_TAG_BYTES = 16;
// SPKI header for id-ecPublicKey + prime256v1, BIT STRING of 66 bytes (§5a).
const SPKI_P256_PREFIX = Buffer.from("3059301306072a8648ce3d020106082a8648ce3d030107034200", "hex");
const ALNUM = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** generateRandomString(): CSPRNG, uniform over 62 chars. */
export function generateRandomString(length = 16): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALNUM.charAt(randomInt(0, ALNUM.length));
  return out;
}

/** hash_equals(). */
export function hashEquals(known: string, user: string): boolean {
  const a = Buffer.from(known, "utf8");
  const b = Buffer.from(user, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** base64_decode($s, true): standard alphabet, whitespace skipped, padding checked. */
export function base64DecodeStrict(input: string): Buffer | null {
  let data = "";
  let padding = 0;
  for (const ch of input) {
    if (ch === "=") {
      padding++;
      continue;
    }
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") continue;
    if (padding || !/^[A-Za-z0-9+/]$/.test(ch)) return null;
    data += ch;
  }
  if (data.length % 4 === 1) return null;
  if (padding && (padding > 2 || (data.length + padding) % 4 !== 0)) return null;
  return Buffer.from(data, "base64");
}

/**
 * cfs_ecdh_session_key(): null when the client key is not a valid uncompressed P-256
 * point; throws (like the legacy RuntimeException) when derivation fails.
 */
export function ecdhSessionKey(
  clientPubB64: unknown,
  sessionId: string,
): { key: Buffer; serverPub: string } | null {
  const raw = base64DecodeStrict(phpToString(clientPubB64));
  if (!raw || raw.length !== 65 || raw[0] !== 0x04) return null;
  try {
    // OpenSSL rejects off-curve points, as openssl_pkey_get_public() did.
    createPublicKey({ key: Buffer.concat([SPKI_P256_PREFIX, raw]), format: "der", type: "spki" });
  } catch {
    return null;
  }

  const ecdh = createECDH("prime256v1");
  try {
    ecdh.generateKeys();
  } catch {
    throw new Error("EC key generation failed.");
  }
  let shared: Buffer;
  try {
    shared = ecdh.computeSecret(raw);
  } catch {
    throw new Error("ECDH derivation failed.");
  }
  const serverPub = ecdh.getPublicKey(); // 0x04 || X(32) || Y(32)
  if (shared.length !== 32 || serverPub.length !== 65) throw new Error("ECDH derivation failed.");

  const key = Buffer.from(
    hkdfSync("sha256", shared, Buffer.from(sessionId, "latin1"), HKDF_INFO, GCM_KEY_BYTES),
  );
  return { key, serverPub: serverPub.toString("base64") };
}

/** sealGCM(): base64(iv12 || ciphertext || tag16), AAD = session_id. */
export function sealGCM(plain: string, key: Buffer, aad: string): string {
  const iv = randomBytes(GCM_IV_BYTES);
  const cipher = createCipheriv("aes-128-gcm", key, iv, { authTagLength: GCM_TAG_BYTES });
  cipher.setAAD(Buffer.from(aad, "latin1"));
  const ct = Buffer.concat([cipher.update(Buffer.from(plain, "utf8")), cipher.final()]);
  return Buffer.concat([iv, ct, cipher.getAuthTag()]).toString("base64");
}

/** openGCM(): plaintext bytes, or null (bad base64, too short, wrong key size, auth failure). */
export function openGCM(blob: unknown, key: Buffer, aad: string): Buffer | null {
  const raw = base64DecodeStrict(phpToString(blob));
  if (!raw || raw.length <= GCM_IV_BYTES + GCM_TAG_BYTES || key.length !== GCM_KEY_BYTES) return null;
  const iv = raw.subarray(0, GCM_IV_BYTES);
  const tag = raw.subarray(raw.length - GCM_TAG_BYTES);
  const ct = raw.subarray(GCM_IV_BYTES, raw.length - GCM_TAG_BYTES);
  try {
    const decipher = createDecipheriv("aes-128-gcm", key, iv, { authTagLength: GCM_TAG_BYTES });
    decipher.setAAD(Buffer.from(aad, "latin1"));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]);
  } catch {
    return null;
  }
}

// CHG-002 / DEC-020: the 16-byte session key is stored as one AES-256 block (no padding)
// under SESSION_KEY_WRAP_SECRET, as 32 lowercase hex chars (same shape as legacy).
export function wrapSessionKey(key: Buffer): string {
  const cipher = createCipheriv("aes-256-ecb", env.sessionKeyWrapKey, null);
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(key), cipher.final()]).toString("hex");
}

/** cfs_session_key(): stored value must match /^[0-9a-f]{32}$/, then unwrap (CHG-002). */
export function sessionKey(row: DbRow): Buffer | null {
  const hex = phpToString(row.encrypt_key);
  if (!/^[0-9a-f]{32}$/.test(hex)) return null;
  const decipher = createDecipheriv("aes-256-ecb", env.sessionKeyWrapKey, null);
  decipher.setAutoPadding(false);
  return Buffer.concat([decipher.update(Buffer.from(hex, "hex")), decipher.final()]);
}
