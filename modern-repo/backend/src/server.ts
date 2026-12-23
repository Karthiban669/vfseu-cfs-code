import { createApp } from "./app.js";
import { env } from "./config/env.js";

createApp().listen(env.port, () => {
  // Startup log carries no configuration values.
  process.stdout.write(`cfs-backend listening (${env.appEnv})\n`);
});
