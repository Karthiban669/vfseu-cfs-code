// FND-05 client referrer/country/language/mission resolution (bundle L27 `jk`, `EL`, `_L`, `jc`,
// `xL`, `OL`; appendix §12f).
import { K } from "./state";

export interface ReferrerCodes {
  country_code: string;
  language_code: string;
  mission_code: string;
}

export interface ReferrerResolution extends ReferrerCodes {
  referrer: string;
  is_from: number;
}

/** `jk`: UAT or local host. */
export function isUatOrLocalHost(): boolean {
  const h = window.location.hostname.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h.includes("uat.");
}

/** `EL`: path segments 0/1/2 → country/language/mission (lowercased when truthy). */
export function parseReferrerUrl(url: string): ReferrerCodes {
  const out: ReferrerCodes = { country_code: "", language_code: "en", mission_code: "" };
  if (!url) return out;
  let path = url;
  if (/^https?:\/\//i.test(url)) {
    try {
      path = new URL(url).pathname || "";
    } catch {
      path = url;
    }
  }
  const parts = path.split("/").filter(Boolean);
  if (parts[0]) out.country_code = parts[0].toLowerCase();
  if (parts[1]) out.language_code = parts[1].toLowerCase();
  if (parts[2]) out.mission_code = parts[2].toLowerCase();
  return out;
}

/** `_L`: values from the locked state. */
function lockedResolution(): ReferrerResolution {
  return {
    country_code: String(K.country_code || "").toLowerCase(),
    language_code: String(K.language_code || K.selected_language || "en").toLowerCase(),
    mission_code: String(K.mission_code || "").toLowerCase(),
    referrer: K.referrer || "",
    is_from: K.referrer_is_from ? 1 : 0,
  };
}

/**
 * `jc`: `?referrer=` is honoured only on UAT/localhost or with `is_from=mioot`;
 * otherwise document.referrer. is_from = 1 only when the query referrer was used
 * on a non-UAT, non-local host.
 */
export function resolveReferrer(search: string = window.location.search): ReferrerResolution {
  if (K.referrer_locked) return lockedResolution();
  const q = new URLSearchParams(search);
  const queryReferrer = String(q.get("referrer") || "").trim();
  const isMioot = String(q.get("is_from") || "").trim().toLowerCase() === "mioot";
  const s = isUatOrLocalHost() || isMioot ? queryReferrer : "";
  const u = s || String(document.referrer || "").trim();
  return { ...parseReferrerUrl(u), referrer: u, is_from: s && !isUatOrLocalHost() ? 1 : 0 };
}

/** `xL`: lock the resolved referrer in memory. */
export function lockReferrer(v: Partial<ReferrerResolution>): void {
  K.referrer = v.referrer || "";
  K.country_code = v.country_code || "";
  K.mission_code = v.mission_code || "";
  K.language_code = v.language_code || "en";
  K.referrer_is_from = v.is_from === 1;
  K.referrer_locked = true;
}

/** `OL`: drop the whole query string (keeps hash) when referrer/is_from was present. */
export function stripReferrerQuery(): void {
  const q = new URLSearchParams(window.location.search);
  // Presence test (has); the bundle's exact test is not recorded in the appendix (see report).
  if (!q.has("referrer") && !q.has("is_from")) return;
  window.history.replaceState(
    window.history.state,
    "",
    window.location.pathname + (window.location.hash || ""),
  );
}
