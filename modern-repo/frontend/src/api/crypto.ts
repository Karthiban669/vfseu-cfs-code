// FND-02 client crypto (bundle L27 `rL`, `oL`, `UE`, `LE`, `ME`, `ki`).
// Byte format must match the backend: appendix §5 / §12c.
//   ECDH P-256 (non-extractable private key), raw 65-byte public point, standard base64.
//   HKDF-SHA256: IKM = 32-byte shared secret, salt = UTF-8 session_id, info = "cfs.session.v2", L = 16.
//   AES-128-GCM, 12-byte IV, 128-bit tag, AAD = UTF-8 session_id; blob = base64(iv ‖ ct ‖ tag).

const ECDH_PARAMS: EcKeyGenParams & EcKeyImportParams = { name: "ECDH", namedCurve: "P-256" };
const HKDF_INFO = "cfs.session.v2";
const IV_BYTES = 12;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** `LE`: bytes → standard padded base64 via btoa. */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

/** `ME`: atob(String(a || "")) → bytes. atob errors propagate as in the bundle. */
export function base64ToBytes(value: unknown): Uint8Array<ArrayBuffer> {
  const binary = atob(String(value || ""));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

/** `ki`: WebCrypto availability check. */
export function requireSubtle(): SubtleCrypto {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("Secure crypto is not available in this browser.");
  }
  return crypto.subtle;
}

export interface KeyExchange {
  /** Base64 of the raw uncompressed client public point (sent as `client_pub`). */
  publicKey: string;
  /** Derives the non-extractable AES-GCM-128 session key from the server reply. */
  finish(serverPub: unknown, sessionId: unknown): Promise<CryptoKey>;
}

/** `rL`: ephemeral ECDH key pair + deferred key derivation. */
export async function createKeyExchange(): Promise<KeyExchange> {
  const subtle = requireSubtle();
  const pair = (await subtle.generateKey(ECDH_PARAMS, false, ["deriveBits"])) as CryptoKeyPair;
  const rawPub = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));

  return {
    publicKey: bytesToBase64(rawPub),
    async finish(serverPub: unknown, sessionId: unknown): Promise<CryptoKey> {
      const peer = await subtle.importKey("raw", base64ToBytes(serverPub), ECDH_PARAMS, false, []);
      const shared = await subtle.deriveBits({ name: "ECDH", public: peer }, pair.privateKey, 256);
      const hkdfKey = await subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
      return subtle.deriveKey(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt: encoder.encode(String(sessionId)),
          info: encoder.encode(HKDF_INFO),
        },
        hkdfKey,
        { name: "AES-GCM", length: 128 },
        false,
        ["encrypt", "decrypt"],
      );
    },
  };
}

/** `oL`: seal JSON.stringify(obj) → base64(iv ‖ ct ‖ tag). */
export async function sealJson(obj: unknown, key: CryptoKey, aad: unknown): Promise<string> {
  const subtle = requireSubtle();
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const cipher = new Uint8Array(
    await subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(String(aad)), tagLength: 128 },
      key,
      encoder.encode(JSON.stringify(obj)),
    ),
  );
  const out = new Uint8Array(iv.length + cipher.length);
  out.set(iv, 0);
  out.set(cipher, iv.length);
  return bytesToBase64(out);
}

/** `UE`: open base64(iv ‖ ct ‖ tag) and JSON.parse the plaintext. */
export async function openJson(blob: unknown, key: CryptoKey, aad: unknown): Promise<unknown> {
  const subtle = requireSubtle();
  const bytes = base64ToBytes(blob);
  if (bytes.length <= 28) throw new Error("Unable to decrypt response.");
  const plain = await subtle.decrypt(
    {
      name: "AES-GCM",
      iv: bytes.slice(0, IV_BYTES),
      additionalData: encoder.encode(String(aad)),
      tagLength: 128,
    },
    key,
    bytes.slice(IV_BYTES),
  );
  return JSON.parse(decoder.decode(plain));
}
