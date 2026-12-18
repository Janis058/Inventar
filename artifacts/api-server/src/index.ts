import { recordVersion } from "./lib/control";
import { maintain, nextWeekly } from "./lib/vault";
import app from "./app";
import { logger } from "./lib/logger";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const server = app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  try {
    recordVersion();
  } catch (err) {
    logger.error({ err }, "Versionswechsel konnte nicht protokolliert werden");
  }

  // Run on startup, then hourly or at the weekly deadline if it falls sooner.
  async function scheduleMaintenance() {
    await maintain();
    const remaining = nextWeekly() - Date.now();
    const delay = remaining > 0 ? Math.min(remaining, 3600000) : 3600000;
    setTimeout(scheduleMaintenance, delay).unref();
  }
  void scheduleMaintenance();
  logger.info({ port }, "Server listening");
});

// Docker sends SIGTERM before replacing the container.
process.once("SIGTERM", () => {
  server.close(() => process.exit(0));
});
