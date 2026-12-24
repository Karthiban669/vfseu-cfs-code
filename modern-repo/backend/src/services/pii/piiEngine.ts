// FORM-05: pii-guard merged in-process (DEC-002, DEC-024). Replaces the legacy
// /api/validate-pii hop (appendix §7). /api/contact, /api/health, the separate port and
// CORS are dropped (CHG-015); PII_NLP_PORT / PORT are not read here.
import { readFileSync } from "node:fs";
import { env as transformersEnv } from "@huggingface/transformers";
import { env } from "../../config/env.js";
import { logServerError } from "../errorLog.js";
// Importing nlpEntityDetector.js runs its import-time `env.allowLocalModels = false`,
// so the local-only settings below are applied after this import, before preload.
import { isNlpReady, preloadModel } from "./legacy/nlpEntityDetector.js";
import { detectPiiHybrid, type HybridPiiMatch } from "./legacy/hybridPiiDetector.js";

/** publicMatches() shape (appendix §7b): start, end and score dropped. */
export interface PublicMatch {
  type: unknown;
  value: unknown;
  highlight: unknown;
  severity: unknown;
  source: unknown;
}

/** Legacy 200 body of /api/validate-pii. */
export interface ValidatePiiResult {
  severity: string;
  matches: PublicMatch[];
  nlpReady: boolean;
}

function publicMatches(ms: HybridPiiMatch[] | null | undefined): PublicMatch[] {
  return (ms || []).map((item) => ({
    type: item.type,
    value: item.value,
    highlight: item.highlight || "",
    severity: item.severity,
    source: item.source || "regex",
  }));
}

/**
 * In-process /api/validate-pii handler body (appendix §7a). A throw here corresponds to the
 * legacy 500 {severity:"none",matches:[],message:"PII validation failed."}, which the PHP
 * side turns into the config block (DEC-006); the caller does that mapping.
 */
export async function validatePii(text: unknown): Promise<ValidatePiiResult> {
  const source = typeof text === "string" ? text : "";
  try {
    const result = await detectPiiHybrid(source);
    return { severity: result.severity, matches: publicMatches(result.matches), nlpReady: result.nlpReady };
  } catch (err) {
    // Legacy console.error('[validate-pii]', error); redacted (error may carry text).
    logServerError("validate-pii", err);
    throw err;
  }
}

export function piiNlpReady(): boolean {
  return isNlpReady();
}

/** Appendix §7e.3: hybridPiiDetector silently uses an empty set if the city list is unreadable. */
function checkExtendedCityList(): void {
  try {
    const list: unknown = JSON.parse(
      readFileSync(new URL("./legacy/lexicon/cityNamesExtended.json", import.meta.url), "utf8"),
    );
    if (!Array.isArray(list) || list.length === 0) {
      process.stderr.write("[cfs] pii: extended city list is empty\n");
    }
  } catch (err) {
    logServerError("pii extended city list", err);
  }
}

/**
 * Startup (appendix §7e.4). DEC-014/DEC-025: model loads only from PII_MODEL_DIR, no Hub
 * download. DEC-031: on failure log (name/code only) and keep running regex-only
 * (nlpReady=false). Awaited before listen (legacy parity), so no request runs before it finishes.
 */
export async function initPiiEngine(): Promise<void> {
  checkExtendedCityList();
  transformersEnv.allowLocalModels = true;
  transformersEnv.allowRemoteModels = false;
  transformersEnv.localModelPath = env.piiModelDir;
  try {
    await preloadModel();
    process.stdout.write("[cfs] pii: NER model loaded\n");
  } catch (err) {
    logServerError("pii model load (regex-only mode)", err);
  }
}
