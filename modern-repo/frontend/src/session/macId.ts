// FND-02 device id (bundle L27 `AE`, `tL`, `NE`, `aL`, `xk`, `Ok`, `DE`; appendix §12b).
// Only value the legacy client persists. Generation keeps the bundle's byte % 62 mapping.
import { K } from "./state";

const STORAGE_KEY = "cfs_form_mac_id";
const MAC_ID_PATTERN = /^[A-Za-z0-9]{32,64}$/;
const CHARSET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** `NE` */
export function isValidMacId(value: unknown): boolean {
  return MAC_ID_PATTERN.test(String(value || ""));
}

/** `aL`: 32 chars from getRandomValues, charset[byte % 62]. */
function generateMacId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) out += CHARSET[bytes[i] % CHARSET.length];
  return out;
}

/** `xk` */
function readStored(storage: Storage): string {
  try {
    const value = storage.getItem(STORAGE_KEY);
    return isValidMacId(value) ? (value as string) : "";
  } catch {
    return "";
  }
}

/** `Ok` */
function writeStored(storage: Storage, value: string): void {
  try {
    storage.setItem(STORAGE_KEY, value);
  } catch {
    /* ignored, as in the bundle */
  }
}

/**
 * `DE`: in-memory value, else localStorage, else sessionStorage, else new.
 * Always written back to both storages. The window.localStorage/sessionStorage
 * property access is outside the try, as in the bundle.
 */
export function getMacId(): string {
  if (isValidMacId(K.mac_id)) return K.mac_id as string;
  const value =
    readStored(window.localStorage) || readStored(window.sessionStorage) || generateMacId();
  writeStored(window.localStorage, value);
  writeStored(window.sessionStorage, value);
  K.mac_id = value;
  return value;
}
