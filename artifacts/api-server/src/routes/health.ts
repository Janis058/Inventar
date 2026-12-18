import { updateReady } from "../lib/vault";
import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/healthz", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
});

// A read-only signal for the host after it has blocked new writes.
router.get("/update-ready", (_req, res) => {
  res.set("Cache-Control", "no-store").json({ ready: updateReady() });
});

export default router;
