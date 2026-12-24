// PHP 8.1 value semantics the legacy endpoints rely on (FND-01..08, appendix §0, §5e).
// Mechanical translations only; no business rules live here.

/** A JSON-decoded value PHP's json_decode(..., true) would turn into an array (object or list). */
export type PhpArray = Record<string, unknown> | unknown[];

/** Thrown where PHP 8 raises a TypeError that escapes `catch (Exception)` (appendix §0, DEC-021). */
export class PhpTypeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PhpTypeError";
  }
}

const TRIM_CHARS = " \t\n\r\0\x0B";

export function phpTrim(s: string, chars: string = TRIM_CHARS): string {
  let start = 0;
  let end = s.length;
  while (start < end && chars.includes(s.charAt(start))) start++;
  while (end > start && chars.includes(s.charAt(end - 1))) end--;
  return s.slice(start, end);
}

/** strtolower(): ASCII only. */
export function asciiLower(s: string): string {
  return s.replace(/[A-Z]+/g, (m) => m.toLowerCase());
}

export function isPhpArray(v: unknown): v is PhpArray {
  return v !== null && typeof v === "object" && !Buffer.isBuffer(v);
}

/** `$arr['key'] ?? default` read: undefined when missing, null, or not an array. */
export function get(obj: unknown, key: string): unknown {
  if (!isPhpArray(obj) || !Object.hasOwn(obj, key)) return undefined;
  const v = (obj as Record<string, unknown>)[key];
  return v === null ? undefined : v;
}

/** PHP float to string (precision=14, %.14G style). */
function phpFloatToString(n: number): string {
  if (Number.isNaN(n)) return "NAN";
  if (!Number.isFinite(n)) return n > 0 ? "INF" : "-INF";
  if (n === 0) return Object.is(n, -0) ? "-0" : "0";
  const [mantissa, exp] = Math.abs(n).toExponential(13).split("e");
  const e = Number(exp);
  const digits = (mantissa ?? "").replace(".", "");
  let out: string;
  if (e < -4 || e >= 14) {
    let m = `${digits.charAt(0)}.${digits.slice(1)}`.replace(/0+$/, "");
    if (m.endsWith(".")) m += "0";
    out = `${m}E${e < 0 ? "-" : "+"}${Math.abs(e)}`;
  } else if (e >= 0) {
    const intPart = digits.slice(0, e + 1);
    const frac = digits.slice(e + 1).replace(/0+$/, "");
    out = frac ? `${intPart}.${frac}` : intPart;
  } else {
    out = `0.${("0".repeat(-e - 1) + digits).replace(/0+$/, "")}`;
  }
  return (n < 0 ? "-" : "") + out;
}

/** (string) cast. Arrays give "Array" (PHP 8 warning, not an error). */
export function phpToString(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "1" : "";
  // JSON integers are treated as PHP ints; other numbers as floats.
  if (typeof v === "number") return Number.isSafeInteger(v) ? String(v) : phpFloatToString(v);
  if (typeof v === "bigint") return v.toString();
  if (Buffer.isBuffer(v)) return v.toString("utf8");
  if (typeof v === "object") return "Array";
  return String(v);
}

/** trim($x) with no cast: arrays are a TypeError on PHP 8 (appendix §9d). */
export function phpTrimArg(v: unknown): string {
  if (isPhpArray(v)) {
    throw new PhpTypeError("trim(): Argument #1 ($string) must be of type string, array given");
  }
  return phpTrim(phpToString(v));
}

/** intval(). */
export function phpIntval(v: unknown): number {
  if (v === null || v === undefined) return 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return Number.isFinite(v) ? Math.trunc(v) : 0;
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "string") {
    const m = /^[ \t\n\r\v\f]*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/.exec(v);
    if (!m) return 0;
    const n = Number(m[1]);
    return Number.isFinite(n) ? Math.trunc(n) : 0;
  }
  if (isPhpArray(v)) return Object.keys(v).length > 0 ? 1 : 0;
  return 0;
}

/** empty(). */
export function phpEmpty(v: unknown): boolean {
  if (v === null || v === undefined || v === false || v === 0 || v === "" || v === "0") return true;
  if (isPhpArray(v)) return Object.keys(v).length === 0;
  return false;
}

/** json_encode() with no flags: "/" escaped as "\/", non-ASCII as \uXXXX (appendix §5e). */
export function phpJsonEncode(value: unknown): string {
  const json = JSON.stringify(value) ?? "null";
  return json.replace(/[\u0080-\uffff/]/g, (ch) =>
    ch === "/" ? "\\/" : `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

/**
 * parse_url() for absolute URLs: host (brackets kept, no IDN, case kept) and path
 * (no query/fragment). Returns null where PHP returns false (empty host, bad port).
 * Approximation of PHP's parser for the inputs FND handles.
 */
export function phpParseHttpUrl(url: string): { host: string; path: string } | null {
  const scheme = /^[A-Za-z][A-Za-z0-9+.-]*:\/\//.exec(url);
  if (!scheme) return null;
  const rest = url.slice(scheme[0].length);
  const cut = rest.search(/[/?#]/);
  let authority = cut === -1 ? rest : rest.slice(0, cut);
  const tail = cut === -1 ? "" : rest.slice(cut);
  const at = authority.lastIndexOf("@");
  if (at !== -1) authority = authority.slice(at + 1);

  let host = authority;
  let port = "";
  const close = authority.startsWith("[") ? authority.indexOf("]") : -1;
  if (close !== -1) {
    host = authority.slice(0, close + 1);
    const after = authority.slice(close + 1);
    if (after !== "" && !after.startsWith(":")) return null;
    port = after.slice(1);
  } else {
    const colon = authority.lastIndexOf(":");
    if (colon !== -1) {
      host = authority.slice(0, colon);
      port = authority.slice(colon + 1);
    }
  }
  if (port !== "" && (!/^\d{1,5}$/.test(port) || Number(port) > 65535)) return null;
  if (host === "") return null;

  const pathEnd = tail.search(/[?#]/);
  return { host, path: pathEnd === -1 ? tail : tail.slice(0, pathEnd) };
}
