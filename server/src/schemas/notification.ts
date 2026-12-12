import { z } from "zod";

export const channelSchema = z.enum(["EMAIL", "SMS"]);
export const providerModeSchema = z.enum(["HEALTHY", "SLOW", "FAIL_503"]);
export const statusSchema = z.enum([
  "SCHEDULED",
  "PROCESSING",
  "DELIVERED",
  "FAILED",
  "CANCELLED",
]);

export const createNotificationSchema = z
  .object({
    recipient: z.string().trim().min(1, "Recipient is required").max(255),
    message: z.string().trim().min(1, "Message is required").max(2000),
    primaryChannel: channelSchema,
    fallbackChannel: channelSchema.nullable().optional(),
    delaySeconds: z.coerce.number().int().min(0).max(86400).default(0),
  })
  .refine(
    (data) => !data.fallbackChannel || data.fallbackChannel !== data.primaryChannel,
    {
      message: "Fallback channel cannot be the same as primary channel",
      path: ["fallbackChannel"],
    }
  );

export const rescheduleSchema = z.object({
  delaySeconds: z.coerce.number().int().min(0).max(86400),
});

export const updateProviderSchema = z.object({
  mode: providerModeSchema,
});

export const listQuerySchema = z.object({
  status: statusSchema.optional(),
  channel: channelSchema.optional(),
});
