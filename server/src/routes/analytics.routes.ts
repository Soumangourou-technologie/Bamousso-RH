import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import {
  getAnalyticsSummary,
  getLeavesPerMonth,
  getAttendanceTrend,
  getWorkforceEvolution,
} from "../controllers/analytics.controller.js";

const router = Router();

router.use(authenticate);

router.get("/summary", getAnalyticsSummary);
router.get("/leaves-per-month", getLeavesPerMonth);
router.get("/attendance-trend", getAttendanceTrend);
router.get("/workforce-evolution", getWorkforceEvolution);

export default router;
