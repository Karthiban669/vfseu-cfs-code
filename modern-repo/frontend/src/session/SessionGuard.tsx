// FND-09 + FND-03: bundle L29 `B4` (appendix §12i). Renders nothing.
// - sessionExpired / accessDenied events: clear session credentials, navigate(replace)
//   to the matching route unless already there.
// - Keep-alive: capture-phase click/keydown/change/focusin, 400 ms debounce, one IamLive
//   in flight. Registered only if, when the effect runs, the route is not
//   /session-expired, /access-denied or /success and a session exists. Effect deps are
//   [pathname] exactly as in the bundle, so on a normal first load it may never register
//   (GAP-FND-5: reproduced as written, runtime confirmation pending).
import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { iamLive } from "../api/endpoints";
import {
  ACCESS_DENIED_EVENT,
  ACCESS_DENIED_PATH,
  SESSION_EXPIRED_EVENT,
  SESSION_EXPIRED_PATH,
  SUCCESS_PATH,
} from "./events";
import { K, clearSessionCredentials } from "./state";

const ACTIVITY_EVENTS = ["click", "keydown", "change", "focusin"] as const;
const KEEP_ALIVE_DEBOUNCE_MS = 400;

export function SessionGuard(): null {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const inFlight = useRef(false);

  useEffect(() => {
    const onExpired = () => {
      clearSessionCredentials();
      if (pathname !== SESSION_EXPIRED_PATH) navigate(SESSION_EXPIRED_PATH, { replace: true });
    };
    const onDenied = () => {
      clearSessionCredentials();
      if (pathname !== ACCESS_DENIED_PATH) navigate(ACCESS_DENIED_PATH, { replace: true });
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    window.addEventListener(ACCESS_DENIED_EVENT, onDenied);
    return () => {
      window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
      window.removeEventListener(ACCESS_DENIED_EVENT, onDenied);
    };
  }, [pathname, navigate]);

  useEffect(() => {
    if (
      pathname === SESSION_EXPIRED_PATH ||
      pathname === ACCESS_DENIED_PATH ||
      pathname === SUCCESS_PATH ||
      !K.session_id
    ) {
      return undefined;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const ping = async () => {
      if (!K.session_id || inFlight.current) return;
      inFlight.current = true;
      try {
        // Result handled only through handleResponse's window events.
        await iamLive();
      } finally {
        inFlight.current = false;
      }
    };
    const onActivity = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void ping();
      }, KEEP_ALIVE_DEBOUNCE_MS);
    };

    for (const name of ACTIVITY_EVENTS) window.addEventListener(name, onActivity, true);
    return () => {
      for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, onActivity, true);
      clearTimeout(timer);
    };
    // Deps [pathname] only, as in the bundle (GAP-FND-5).
  }, [pathname]);

  return null;
}
