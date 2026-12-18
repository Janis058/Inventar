import express, { type Express } from "express";
import { Problem, logEvent } from "./lib/control";
import type { ErrorRequestHandler } from "express";
import pinoHttp from "pino-http";
import path from "path";
import fs from "fs";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use((_req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  res.set("X-Frame-Options", "DENY");
  next();
});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded tool images from the data/images directory
const dataDir = process.env.DB_DIR ?? path.join(process.cwd(), "data");
const imagesDir = path.join(dataDir, "images");
if (!fs.existsSync(imagesDir)) {
  fs.mkdirSync(imagesDir, { recursive: true });
}
app.use(
  "/api/images",
  (_req, res, next) => {
    res.set("Content-Security-Policy", "default-src 'none'; sandbox");
    next();
  },
  express.static(imagesDir),
);

app.use("/api", router);
const handleError: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const code =
    err instanceof Problem
      ? err.status
      : err?.code === "LIMIT_FILE_SIZE"
        ? 413
        : err?.status === 400
          ? 400
          : 500;
  if (code >= 500) {
    logEvent(
      "Fehler bei " + req.method + " " + String(req.route?.path ?? "API"),
      "error",
    );
    logger.error({ err }, "API-Fehler");
  }
  res
    .status(code)
    .json({
      error:
        err instanceof Problem
          ? err.message
          : code === 413
            ? "Datei zu groß."
            : "Aktion fehlgeschlagen. Bitte Eingaben und Speicher prüfen.",
    });
};
app.use(handleError);

// In production (Docker), serve the compiled frontend and handle SPA routing.
// The public/ directory is copied into the container alongside dist/ at build time.
if (process.env.NODE_ENV === "production") {
  const publicDir = path.resolve(process.cwd(), "public");
  if (fs.existsSync(publicDir)) {
    app.use(express.static(publicDir));
    // SPA catch-all: return index.html for any non-API path so client-side
    // routing (wouter) works on direct URL access or page refresh.
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(publicDir, "index.html"));
    });
  }
}

export default app;
