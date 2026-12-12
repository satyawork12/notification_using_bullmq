import { Router, Request, Response } from "express";
import { notificationQueue } from "../lib/queue";

const router = Router();

router.get("/metrics", async (_req: Request, res: Response) => {
  const counts = await notificationQueue.getJobCounts(
    "waiting",
    "delayed",
    "active",
    "completed",
    "failed"
  );
  res.json(counts);
});

export default router;
