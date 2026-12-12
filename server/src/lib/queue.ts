import { Queue } from "bullmq";
import { redisConnection } from "./redis";

export const QUEUE_NAME = "notifications";

export interface NotificationJobData {
  notificationId: number;
}

export const notificationQueue = new Queue<NotificationJobData>(QUEUE_NAME, {
  connection: redisConnection,
});

export const getJobId = (id: number) => `notification-${id}`;
