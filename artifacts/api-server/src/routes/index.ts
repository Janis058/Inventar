import admin from "./admin";
import { writeGuard } from "../lib/vault";
import { Router, type IRouter } from "express";
import healthRouter from "./health";
import boxesRouter from "./boxes";
import toolsRouter from "./tools";
import statsRouter from "./stats";
import uploadRouter from "./upload";
import backupRouter from "./backup";

const router: IRouter = Router();

router.use(healthRouter);
router.use(writeGuard);
router.use("/admin", admin);
router.use(boxesRouter);
router.use(toolsRouter);
router.use(statsRouter);
router.use(uploadRouter);
router.use(backupRouter);

export default router;
