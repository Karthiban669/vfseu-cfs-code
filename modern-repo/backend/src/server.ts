import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { initPiiEngine } from "./services/pii/piiEngine.js";

// FORM-05: legacy pii-guard listened only after the NER preload finished, so listen waits
// for it here too. initPiiEngine never throws: on load failure it logs and the server
// starts regex-only (DEC-031).
await initPiiEngine();

createApp().listen(env.port, () => {
  // Startup log carries no configuration values.
  process.stdout.write(`cfs-backend listening (${env.appEnv})\n`);
});
