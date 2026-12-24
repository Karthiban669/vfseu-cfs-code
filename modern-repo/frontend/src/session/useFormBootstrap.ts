// FND bootstrap hook for the form page (bundle L29 `rw` useEffect([]) with module flag `iw`).
// Not mounted yet: the form page (routes "/" and "/login") waits for the React source
// (DEC-019, GAP-002). The page calls this hook with its state setters.
import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { runBootstrap, type BootstrapHandlers } from "./bootstrap";

/** `iw`: once per page load (also guards StrictMode double effects). */
let bootstrapStarted = false;

export function useFormBootstrap(handlers: BootstrapHandlers): void {
  const navigate = useNavigate();
  const location = useLocation();
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  useEffect(() => {
    if (bootstrapStarted) return;
    bootstrapStarted = true;
    void runBootstrap(handlersRef.current, pathnameRef.current, navigate);
    // Empty deps: run once, as in the bundle.
  }, []);
}
