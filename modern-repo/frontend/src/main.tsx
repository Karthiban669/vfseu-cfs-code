import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
// Legacy compiled stylesheet (Bootstrap 5 + app styles), ported as-is (DEC-017).
import "./assets/legacy/legacy.css";
import App from "./App";
import { SessionProvider } from "./session/SessionProvider";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <SessionProvider>
        <App />
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
