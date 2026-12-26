// FORM-04: port of api/piiNlpClient.php scanPiiNlp() and the live piiDetector.php helpers
// (FORM appendix §4, §6) over the in-process detector (DEC-002, DEC-006, DEC-024).
import { dbSelect, type DbRow } from "../../config/db.js";
import { logServerError } from "../errorLog.js";
import { asciiLower, phpEmpty, phpJsonEncodeUnescapedUnicode, phpToString, phpTrim } from "../phpCompat.js";
import { UCP_S, UCP_S_BODY, UCP_WB, breaksPhpHashDelimiter, pcreToJs, hasNestedQuantifier } from "./pcre.js";
import { validatePii, type ValidatePiiResult } from "./piiEngine.js";
import { BudgetedRegex } from "./budgetedRegex.js";
import { consumePiiCheck } from "./piiRateLimit.js";
import { consumeIpLimit } from "../ipRateLimit.js";
import { spokenNumberHighlights } from "./spokenNumbers.js";

export interface PiiScanResult {
  blocked: boolean;
  warned: boolean;
  types: string[];
  labels: string[];
  highlights: string[];
  message: string;
  warning: string;
  nlpReady: boolean;
}

/**
 * Per-request state: script cache (legacy per-request static), limiter keys (CHG-016
 * session, CHG-035 client IP) and the once-per-window log of an IP refusal.
 */
export interface ScanContext {
  sessionKey: string;
  ip: string;
  onIpLimit: () => Promise<void>;
  scriptCache: Map<string, DbRow | null>;
}

/** `ip` is required: an empty value would put every caller in one shared PII limit. */
export function newScanContext(
  sessionKey: string,
  ip: string,
  onIpLimit: () => Promise<void> = async () => {},
): ScanContext {
  return { sessionKey, ip, onIpLimit, scriptCache: new Map() };
}

const LEGACY_BODY_LIMIT_BYTES = 32768; // pii-guard express.json({limit:'32kb'}) → 413 → config

/** §4h. */
function emptyResult(): PiiScanResult {
  return { blocked: false, warned: false, types: [], labels: [], highlights: [], message: "", warning: "", nlpReady: false };
}

/** §4c config block (DEC-006, CHG-016 over-limit). */
function configResult(): PiiScanResult {
  return {
    blocked: true,
    warned: false,
    types: ["config"],
    labels: [],
    highlights: [],
    message: "Unable to validate this field. Please try again later.",
    warning: "",
    nlpReady: false,
  };
}

/** §4a script-gate block. */
function languageScriptResult(): PiiScanResult {
  return {
    blocked: true,
    warned: false,
    types: ["language_script"],
    labels: ["selected language"],
    highlights: [],
    message: "Please enter this field in the selected language only.",
    warning: "",
    nlpReady: false,
  };
}

// ---- §6 script gate -------------------------------------------------------------------

const EN_SCRIPT_REGEX = "^[A-Za-z0-9\\t\\n\\r\\p{P}\\p{S}\\p{Zs}]+$";
const DEFAULT_SCRIPT_REGEX = "^[\\p{Latin}\\p{N}\\p{P}\\p{S}\\p{Zs}\\p{M}\\n\\r]+$";

/** cfs_normalize_language_code(). */
export function normalizeLanguageCode(c: unknown): string {
  const code = asciiLower(phpTrim(phpToString(c)));
  return code === "" || code === "english" ? "en" : code;
}

/** cfs_load_pii_script(): DB failure → null (falls back to the default regex). */
async function loadPiiScript(code: string, ctx: ScanContext): Promise<DbRow | null> {
  const key = normalizeLanguageCode(code);
  if (ctx.scriptCache.has(key)) return ctx.scriptCache.get(key) ?? null;
  try {
    const rows = await dbSelect(
      "SELECT language_id, language_code, script_key, allowed_regex FROM pii_language_script WHERE status = 1 AND language_code = :language_code LIMIT 1",
      { language_code: key },
    );
    const row = rows[0] && !phpEmpty(rows[0].allowed_regex) ? rows[0] : null;
    ctx.scriptCache.set(key, row);
    return row;
  } catch (err) {
    logServerError("pii script load", err);
    return null;
  }
}

function allowEnglish(rawIn: unknown): string {
  const raw = phpTrim(phpToString(rawIn));
  if (raw === "") return DEFAULT_SCRIPT_REGEX;
  if (raw.includes("\\p{Latin}")) return raw;
  if (raw.charAt(0) === "^" && raw.charAt(1) === "[") return `^[\\p{Latin}${raw.slice(2)}`;
  return raw;
}

/** cfs_allowed_script_regex(). */
function allowedScriptRegex(code: string, script: DbRow | null): string {
  if (code === "en" || code === "eng") return EN_SCRIPT_REGEX;
  if (script && !phpEmpty(script.allowed_regex)) return allowEnglish(script.allowed_regex);
  return DEFAULT_SCRIPT_REGEX;
}

/**
 * @preg_match('#'.str_replace('#','\#',$pattern).'#u', $source) === 1.
 * Compile failure (PHP) / SyntaxError or untranslatable construct (JS) → false (blocked).
 * TODO(GAP-FORM-2): review the DB allowed_regex values against pcreToJs before go-live; a
 * PCRE-valid regex JS rejects would block every non-English submission for that language.
 */
function scriptGatePasses(pattern: string, source: string): boolean {
  if (breaksPhpHashDelimiter(pattern)) return false;
  // CHG-028: a nested quantifier is refused like a regex that fails to compile (blocked).
  if (hasNestedQuantifier(pattern)) return false;
  let re: RegExp;
  try {
    re = new RegExp(pcreToJs(pattern), "u");
  } catch {
    return false;
  }
  return re.test(source);
}

// ---- §4d match filter -----------------------------------------------------------------

const LABELS = [
  "date of birth", "d.o.b", "d.o.b.", "dob", "birth date", "birthdate", "birthday",
  "passport", "passport number", "passport no", "passport no.", "pp no", "pp no.",
  "national id", "national id number", "nationality", "citizenship",
  "applicant", "applicant name", "full name", "my name is",
  "reference number", "appointment id", "appointment number",
  "bank account", "credit card", "debit card", "upi id", "upi", "pan", "aadhaar",
  "email", "phone", "mobile", "address", "identity document", "identity card",
  "identity proof", "residence permit", "travel document", "travel document number",
  "visa application reference number", "immigration file number", "visa number",
  "date de naissance", "pasaporte", "passeport", "nacionalidad", "nationalité",
  "дата рождения", "паспорт", "национальность",
];

const LABEL_WORDS = LABELS.map((label) => label.split(/[^\p{L}0-9]+/u));

const VOCAB = new Set<string>([
  ..."of the a an and or my your is are no number id card account document documents details information personal proof valid equivalent process renewal date birth dob passport nationality national identity visa applicant name reference appointment phone mobile email address citizenship citizen not none never given disclosed provided want give".split(
    " ",
  ),
  ...LABEL_WORDS.flat()
    .filter((w) => w !== "")
    .map((w) => asciiLower(w)),
]);

function isLabelOnly(source: string, h: string): boolean {
  const hit = asciiLower(phpTrim(h));
  if (hit === "") return true;
  if (/[0-9]/.test(hit) || hit.includes("@")) return false;
  if (LABELS.includes(hit)) return true;
  const words = hit.split(/[^\p{L}]+/u).filter((w) => w !== "");
  if (words.length === 0) return true;
  if (words.every((w) => VOCAB.has(asciiLower(w)))) return true;
  if (words.length === 1) {
    const token = words[0] ?? "";
    const lowerSource = asciiLower(source);
    for (let i = 0; i < LABELS.length; i++) {
      const label = LABELS[i] ?? "";
      if ((LABEL_WORDS[i] ?? []).includes(token) && (source === "" || lowerSource.includes(label))) return true;
    }
  }
  return false;
}

// Non-/u PCRE: ASCII classes; `.*` → `[^\n]*`.
const URL_DOMAIN_RE =
  /^(?:xn--[a-z0-9-]{2,}|[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(com|org|net|edu|gov|io|co|uk|info|biz|xyz|online|site|app|dev|ai|me|us|ca|au|de|fr|ru|cn|jp|br|in|id|ph|my|nz|nl|es|it|ch|se|no|dk|fi|pl|cz|tr|sa|qa|lk|np|vn|th|mx|cc|tv|ly|eu|be|at|ie|pt|kr|tw|ar|cl)\b(?:[/?#:][^\n]*)?$/i;

function isUrl(h: string): boolean {
  const hit = asciiLower(phpTrim(h));
  if (hit === "") return false;
  return /^(https?|ftp|ftps|hxxps?|hxxp):\/\//.test(hit) || hit.startsWith("www.") || URL_DOMAIN_RE.test(hit);
}

function matchHasValue(source: string, m: Record<string, unknown>): boolean {
  const type = phpTrim(phpToString(m.type ?? ""));
  const hl = phpTrim(phpToString(m.highlight ?? ""));
  if (/^Keyword:/i.test(type) && !/^Keyword\+Value:/i.test(type)) return false;
  if (hl !== "" && isLabelOnly(source, hl) && !isUrl(hl)) return false;
  return type !== "" || hl !== "";
}

// ---- §4e highlight re-resolution ------------------------------------------------------

function resolveHighlight(source: string, hit: string): string {
  const needle = phpTrim(hit.replaceAll("##", ""));
  if (needle === "" || source === "" || needle.includes("*")) return "";
  const lower = asciiLower(source);
  const pos = lower.indexOf(asciiLower(needle));
  if (pos !== -1) return source.slice(pos, pos + needle.length);

  const tokens = needle.split(/[ \t\n\v\f\r]+/).filter((t) => t !== "");
  if (tokens.length < 2) return "";
  const firstTok = tokens[0] ?? "";
  const lastTok = tokens[tokens.length - 1] ?? "";
  const first = asciiLower(firstTok);
  const last = asciiLower(lastTok);
  const joined = asciiLower(tokens.join(""));
  let from = 0;
  while (from < lower.length) {
    const start = lower.indexOf(first, from);
    if (start === -1) break;
    const end = lower.indexOf(last, start + first.length);
    if (end !== -1) {
      const span = source.slice(start, end + lastTok.length);
      if (asciiLower(span.replace(/[ \t\n\v\f\r]+/g, "")) === joined) return span;
    }
    from = start + 1;
  }
  return "";
}

// ---- §4f format hits (flags iu → JS giu with UCP macros) ------------------------------

const MONTH =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const STREET =
  "rue|via|street|st\\.?|road|rd\\.?|avenue|ave\\.?|lane|ln\\.?|drive|dr\\.?|blvd|boulevard|way|place|pl\\.?|court|ct\\.?|circle|crescent|strasse|straat|plaza|nagar|layout|colony|gali|marg|sector|block";
const D = "\\p{Nd}";
const SB = UCP_S_BODY;
const S = UCP_S;
const WB = UCP_WB;
const FORMAT_SOURCES = [
  `${WB}${D}{1,2}(?:st|nd|rd|th)?[${SB}.\\/\\-]+(?:${MONTH})\\.?[${SB}.\\/\\-]+${D}{2,4}${WB}`,
  `${WB}(?:${MONTH})\\.?[${SB}.\\/\\-]+${D}{1,2}(?:st|nd|rd|th)?[,${SB}.\\/\\-]+${D}{2,4}${WB}`,
  `${WB}${D}{1,5}(?:${S}*,${S}*|${S}+)(?:(?:${STREET})${S}+[\\p{L}0-9][\\p{L}0-9'.\\-]*|[\\p{L}][\\p{L}0-9'.\\-]*(?:${S}+[\\p{L}][\\p{L}0-9'.\\-]*){0,5}${S}+(?:${STREET}))(?:${S}*,${S}*[\\p{L}0-9'.\\-]+(?:${S}+[\\p{L}0-9'.\\-]*){0,4}){0,4}${WB}`,
];
// Patterns 1 and 2 have single bounded runs and stay on the main thread. Pattern 3 (street
// address) can backtrack catastrophically in Node, so it runs with a 100 ms budget (CHG-029).
const FORMAT_RES = FORMAT_SOURCES.slice(0, 2).map((src) => new RegExp(src, "giu"));
const STREET_FORMAT_BUDGET_MS = 100;
const STREET_FORMAT = new BudgetedRegex(FORMAT_SOURCES[2] as string, "giu", STREET_FORMAT_BUDGET_MS);
const ADDRESS_RE = /\b(?:street|st\.?|road|rd\.?|avenue|lane|drive|nagar|colony|gali|marg)\b/i;

async function formatHighlights(text: string): Promise<string[]> {
  if (phpTrim(text) === "") return [];
  const hits: string[] = [];
  const add = (raw: string): void => {
    const hit = phpTrim(raw);
    if (hit !== "" && !hits.includes(hit)) hits.push(hit);
  };
  for (const re of FORMAT_RES) {
    for (const m of text.matchAll(re)) add(m[0]);
  }
  // Same order as legacy: pattern 3 hits come after patterns 1 and 2.
  for (const raw of await STREET_FORMAT.matchAll(text)) add(raw);
  return hits;
}

// ---- §4c cfs_nlp_validate -------------------------------------------------------------

async function postProcess(source: string, decoded: ValidatePiiResult): Promise<PiiScanResult> {
  const matches = Array.isArray(decoded.matches) ? decoded.matches : [];
  const types: string[] = [];
  const highlights: string[] = [];
  const addType = (t: string) => {
    if (t !== "" && !types.includes(t)) types.push(t);
  };

  for (const m of matches) {
    const rec = m as unknown as Record<string, unknown>;
    if (!matchHasValue(source, rec)) continue;
    const type = phpTrim(phpToString(rec.type ?? ""));
    const resolved = resolveHighlight(source, phpToString(rec.highlight ?? ""));
    if (resolved !== "" && (isUrl(resolved) || !isLabelOnly(source, resolved))) {
      highlights.push(resolved);
      addType(type);
    }
  }
  for (const s of spokenNumberHighlights(source)) {
    const resolved = resolveHighlight(source, s) || s;
    if (resolved !== "" && !highlights.includes(resolved)) {
      highlights.push(resolved);
      addType("Spoken phone / ID number");
    }
  }
  for (const f of await formatHighlights(source)) {
    const resolved = resolveHighlight(source, f) || f;
    if (resolved === "" || highlights.includes(resolved) || isLabelOnly(source, resolved)) continue;
    highlights.push(resolved);
    addType(ADDRESS_RE.test(resolved) ? "Address" : "Date of birth");
  }

  const blocked = highlights.length > 0;
  const labels = [...types];
  return {
    blocked,
    warned: false,
    types,
    labels,
    highlights: [...new Set(highlights)],
    message: blocked
      ? `Please remove personal information, URLs, or unsafe content from this field${labels.length ? ` (detected: ${labels.join(", ")})` : ""}.`
      : "",
    warning: "",
    nlpReady: !phpEmpty(decoded.nlpReady),
  };
}

async function nlpValidate(source: string, ctx: ScanContext): Promise<PiiScanResult> {
  if (phpTrim(source) === "") return emptyResult();
  // Legacy 32 kb body limit (413 → config). Not counted by the limiter (the request never
  // reached the legacy limiter/detector, DEC-030). Unreachable for CHG-020-limited text.
  if (Buffer.byteLength(phpJsonEncodeUnescapedUnicode({ text: source }), "utf8") > LEGACY_BODY_LIMIT_BYTES) {
    return configResult();
  }
  // CHG-035: per-IP count first, then the CHG-016 per-session count (DEC-030).
  const ipLimit = consumeIpLimit("piiCheck", ctx.ip);
  if (!ipLimit.allowed) {
    if (ipLimit.firstRefusal) await ctx.onIpLimit();
    return configResult();
  }
  if (!consumePiiCheck(ctx.sessionKey)) return configResult(); // CHG-016 / DEC-030
  let decoded: ValidatePiiResult;
  try {
    decoded = await validatePii(source);
  } catch {
    return configResult(); // DEC-006 fail-closed
  }
  try {
    return await postProcess(source, decoded);
  } catch (err) {
    // CHG-029 format worker crash: a detection error, so fail closed (DEC-006). A budget
    // timeout is not an error; it gives no pattern-3 hits instead.
    logServerError("pii format worker", err);
    return configResult();
  }
}

/** scanPiiNlp() (§4a). Never throws for detector/script errors (blocked or config instead). */
export async function scanPiiNlp(text: unknown, languageCode: unknown, ctx: ScanContext): Promise<PiiScanResult> {
  const source = typeof text === "string" ? text : "";
  if (phpTrim(source) === "") return emptyResult();
  const code = normalizeLanguageCode(languageCode);
  const script = await loadPiiScript(code, ctx);
  const pattern = allowedScriptRegex(code, script);
  if (pattern !== "" && !scriptGatePasses(pattern, source)) return languageScriptResult();
  return nlpValidate(source, ctx);
}

/** piiBlockMessage() (piiDetector.php). */
export function piiBlockMessage(r: PiiScanResult): string {
  if (!r.blocked && !r.warned) return "";
  if (r.message !== "") return r.message;
  return `Please remove personal information from this field${r.labels.length ? ` (detected: ${r.labels.join(", ")})` : ""}.`;
}
