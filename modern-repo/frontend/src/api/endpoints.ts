// Typed wrappers for the 7 FND endpoints (bundle L27 `pL`, `gL`, `bL`, `vL`, `Ck`, `wL`, `SL`;
// appendix §12e). Paths keep the trailing slash; base URL from VITE_API_BASE_URL (CHG-006).
// Each wrapper turns a thrown error into { status: 0, message } with the legacy text.
import { http } from "./client";
import { createKeyExchange, openJson } from "./crypto";
import { handleResponse, logError, postSealed } from "./envelope";
import type {
  ApiResult,
  CaptchaResult,
  CityResult,
  CountryResult,
  GetSessionSuccess,
  LanguageStringsResult,
  ReasonResult,
  ReferrerPayload,
} from "./types";
import { getMacId } from "../session/macId";

// Console labels: the bundle's exact "<Name> Error:" labels are not recorded in the appendix;
// endpoint names are used (no payloads logged).

interface HttpErrorLike {
  response?: { data?: unknown };
}

/** `pL`: plaintext getSession + ECDH/HKDF key derivation (FND-02). */
export async function getSession(): Promise<GetSessionSuccess | ApiResult> {
  try {
    const exchange = await createKeyExchange();
    const response = await http.post("getSession/", {
      client_pub: exchange.publicKey,
      mac_id: getMacId(),
    });
    const r = (response.data || {}) as Record<string, unknown>;
    if (r.status !== 1 || !r.session_id || !r.server_pub || !r.enc_data) {
      return await handleResponse(r);
    }
    const key = await exchange.finish(r.server_pub, r.session_id);
    const inner = (await openJson(r.enc_data, key, r.session_id)) as
      | { session_token?: unknown }
      | null;
    if (inner?.session_token) {
      return {
        status: 1,
        session_id: r.session_id as string,
        session_token: inner.session_token as string,
        encrypt_key: key,
      };
    }
    return { status: 0, message: "Unable to start session." };
  } catch (e) {
    logError("getSession Error:", e);
    const handled = await handleResponse((e as HttpErrorLike | null)?.response?.data);
    if (handled.access_denied === 1 || handled.session_expired === 1) return handled;
    return { status: 0, message: "Network error while creating session." };
  }
}

/** `gL` (FND-06). */
export async function getCountry(data: ReferrerPayload): Promise<CountryResult> {
  try {
    return await postSealed<CountryResult>("GetCountry/", data);
  } catch (e) {
    logError("GetCountry Error:", e);
    return { status: 0, message: "Network error while fetching countries." };
  }
}

/** `bL(country_id, mission_id)` (FND-07). */
export async function getCity(country_id: unknown, mission_id: unknown): Promise<CityResult> {
  try {
    return await postSealed<CityResult>("GetCity/", { country_id, mission_id });
  } catch (e) {
    logError("GetCity Error:", e);
    return { status: 0, message: "Network error while fetching cities." };
  }
}

/** `vL(country_id, mission_id)` (FND-08). */
export async function getReason(country_id: unknown, mission_id: unknown): Promise<ReasonResult> {
  try {
    return await postSealed<ReasonResult>("getReason/", { country_id, mission_id });
  } catch (e) {
    logError("getReason Error:", e);
    return { status: 0, message: "Network error while fetching reasons." };
  }
}

/** `Ck` (FND-05). */
export async function getLanguageStrings(data: ReferrerPayload): Promise<LanguageStringsResult> {
  try {
    return await postSealed<LanguageStringsResult>("getLanguageStrings/", data);
  } catch (e) {
    logError("getLanguageStrings Error:", e);
    return { status: 0, message: "Network error while fetching languages." };
  }
}

/** `wL`, body {} (FND-04). */
export async function getCaptcha(): Promise<CaptchaResult> {
  try {
    return await postSealed<CaptchaResult>("getCaptcha/", {});
  } catch (e) {
    logError("getCaptcha Error:", e);
    return { status: 0, message: "Network error while loading captcha." };
  }
}

/** `SL`, body {} (FND-03). */
export async function iamLive(): Promise<ApiResult> {
  try {
    return await postSealed("IamLive/", {});
  } catch (e) {
    logError("IamLive Error:", e);
    return { status: 0, message: "Network error while checking session." };
  }
}
