import { Router, Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { getJobId, notificationQueue } from "../lib/queue";
import {
  createNotificationSchema,
  listQuerySchema,
  rescheduleSchema,
} from "../schemas/notification";

const router = Router();

async function enqueueNotification(id: number, delaySeconds: number) {
  await notificationQueue.add(
    "deliver",
    { notificationId: id },
    {
      jobId: getJobId(id),
      delay: delaySeconds * 1000,
      attempts: 1,
      removeOnComplete: true,
      removeOnFail: false,
    }
  );
}

router.get("/", async (req: Request, res: Response) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid filters", errors: parsed.error.flatten() });
    return;
  }

  const { status, channel } = parsed.data;
  const rows = await prisma.notification.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(channel ? { primaryChannel: channel } : {}),
    },
    include: {
      attempts: { orderBy: { attemptNumber: "asc" } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  res.json(rows);
});

router.post("/", async (req: Request, res: Response) => {
  const parsed = createNotificationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { recipient, message, primaryChannel, fallbackChannel, delaySeconds } = parsed.data;
  const scheduledAt = new Date(Date.now() + delaySeconds * 1000);

  const notification = await prisma.notification.create({
    data: {
      recipient,
      message,
      primaryChannel,
      fallbackChannel: fallbackChannel ?? null,
      status: "SCHEDULED",
      scheduledAt,
    },
  });

  try {
    await enqueueNotification(notification.id, delaySeconds);
  } catch (err) {
    await prisma.notification.update({
      where: { id: notification.id },
      data: { status: "FAILED" },
    });
    console.error("Failed to enqueue job:", err);
    res.status(503).json({ message: "Could not enqueue notification in Redis" });
    return;
  }

  res.status(202).json(notification);
});

router.post("/burst", async (_req: Request, res: Response) => {
  const created = [];

  for (let i = 1; i <= 15; i++) {
    const isEmail = i % 2 === 1;
    const notification = await prisma.notification.create({
      data: {
        recipient: isEmail ? `user${i}@example.com` : `+1555000${String(i).padStart(4, "0")}`,
        message: `Burst test notification #${i}`,
        primaryChannel: isEmail ? "EMAIL" : "SMS",
        fallbackChannel: isEmail ? "SMS" : "EMAIL",
        status: "SCHEDULED",
        scheduledAt: new Date(),
      },
    });

    await enqueueNotification(notification.id, 0);
    created.push(notification);
  }

  res.status(202).json({ count: created.length, notifications: created });
});

router.post("/:id/cancel", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ message: "Invalid notification id" });
    return;
  }

  // Atomic check-and-update prevents cancelling a job the worker just claimed
  const result = await prisma.notification.updateMany({
    where: { id, status: "SCHEDULED" },
    data: { status: "CANCELLED" },
  });

  if (result.count === 0) {
    res.status(409).json({ message: "Only SCHEDULED notifications can be cancelled" });
    return;
  }

  const job = await notificationQueue.getJob(getJobId(id));
  if (job) {
    await job.remove().catch(() => {});
  }

  const updated = await prisma.notification.findUnique({
    where: { id },
    include: { attempts: true },
  });
  res.json(updated);
});

router.patch("/:id/reschedule", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ message: "Invalid notification id" });
    return;
  }

  const parsed = rescheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { delaySeconds } = parsed.data;
  const scheduledAt = new Date(Date.now() + delaySeconds * 1000);

  const result = await prisma.notification.updateMany({
    where: { id, status: "SCHEDULED" },
    data: { scheduledAt },
  });

  if (result.count === 0) {
    res.status(409).json({ message: "Only SCHEDULED notifications can be rescheduled" });
    return;
  }

  const oldJob = await notificationQueue.getJob(getJobId(id));
  if (oldJob) {
    await oldJob.remove().catch(() => {});
  }

  await enqueueNotification(id, delaySeconds);

  const updated = await prisma.notification.findUnique({
    where: { id },
    include: { attempts: true },
  });
  res.json(updated);
});

export default router;
