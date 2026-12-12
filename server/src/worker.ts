import "dotenv/config";
import { Worker } from "bullmq";
import { prisma } from "./lib/prisma";
import { NotificationJobData, QUEUE_NAME } from "./lib/queue";
import { ChannelType, redis, redisConnection } from "./lib/redis";
import { sendMockNotification } from "./services/mockProvider";

async function attemptDelivery(
  notificationId: number,
  channel: ChannelType,
  recipient: string,
  message: string,
  attemptNumber: number
) {
  const result = await sendMockNotification(channel, recipient, message);

  await prisma.deliveryAttempt.create({
    data: {
      notificationId,
      channel,
      attemptNumber,
      status: result.ok ? "SUCCESS" : "FAILED",
      latencyMs: result.latencyMs,
      errorMessage: result.errorMessage ?? null,
    },
  });

  return result;
}

const worker = new Worker<NotificationJobData>(
  QUEUE_NAME,
  async (job) => {
    const { notificationId } = job.data;

    // Only claim SCHEDULED rows so cancelled/duplicate jobs exit early
    const claimed = await prisma.notification.updateMany({
      where: { id: notificationId, status: "SCHEDULED" },
      data: { status: "PROCESSING" },
    });
    if (claimed.count === 0) return;

    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!notification) return;

    const firstTry = await attemptDelivery(
      notification.id,
      notification.primaryChannel,
      notification.recipient,
      notification.message,
      1
    );

    if (firstTry.ok) {
      await prisma.notification.update({
        where: { id: notification.id },
        data: { status: "DELIVERED" },
      });
      return;
    }

    if (notification.fallbackChannel) {
      const fallbackTry = await attemptDelivery(
        notification.id,
        notification.fallbackChannel,
        notification.recipient,
        notification.message,
        2
      );

      if (fallbackTry.ok) {
        await prisma.notification.update({
          where: { id: notification.id },
          data: { status: "DELIVERED" },
        });
        return;
      }

      await prisma.notification.update({
        where: { id: notification.id },
        data: { status: "FAILED" },
      });
      throw new Error(fallbackTry.errorMessage || "Fallback delivery failed");
    }

    await prisma.notification.update({
      where: { id: notification.id },
      data: { status: "FAILED" },
    });
    throw new Error(firstTry.errorMessage || "Delivery failed");
  },
  {
    connection: redisConnection,
    concurrency: 3,
    limiter: { max: 5, duration: 1000 },
  }
);

worker.on("ready", () => console.log("Worker started and listening..."));
worker.on("completed", (job) => console.log(`Job ${job.id} delivered`));
worker.on("failed", (job, err) => console.error(`Job ${job?.id} failed: ${err.message}`));

async function shutdown() {
  await worker.close();
  await redis.quit();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
