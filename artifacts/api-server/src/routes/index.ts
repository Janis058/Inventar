import { Router, type IRouter } from "express";
import healthRouter from "./health";
import boxesRouter from "./boxes";
import toolsRouter from "./tools";
import statsRouter from "./stats";
import uploadRouter from "./upload";
import backupRouter from "./backup";
import resetRouter from "./reset";

const router: IRouter = Router();

router.use(healthRouter);
router.use(boxesRouter);
router.use(toolsRouter);
router.use(statsRouter);
router.use(uploadRouter);
router.use(backupRouter);
router.use(resetRouter);

export default router;
