import Redis from "ioredis";

export type ChannelType = "EMAIL" | "SMS";
export type ProviderMode = "HEALTHY" | "SLOW" | "FAIL_503";

function getRedisConfig() {
  if (process.env.REDIS_URL) {
    const url = new URL(process.env.REDIS_URL);
    return {
      host: url.hostname,
      port: Number(url.port) || 6379,
      ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
      ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
      ...(url.protocol === "rediss:" ? { tls: {} } : {}),
    };
  }

  return {
    host: process.env.REDIS_HOST || "127.0.0.1",
    port: Number(process.env.REDIS_PORT) || 6379,
    ...(process.env.REDIS_PASSWORD ? { password: process.env.REDIS_PASSWORD } : {}),
  };
}

export const redisConnection = getRedisConfig();

export const redis = new Redis(redisConnection);

const getKey = (channel: ChannelType) => `provider:mode:${channel}`;

export async function getProviderMode(channel: ChannelType): Promise<ProviderMode> {
  const value = await redis.get(getKey(channel));
  if (value === "SLOW" || value === "FAIL_503") {
    return value;
  }
  return "HEALTHY";
}

export async function getAllProviderModes(): Promise<Record<ChannelType, ProviderMode>> {
  const [EMAIL, SMS] = await Promise.all([
    getProviderMode("EMAIL"),
    getProviderMode("SMS"),
  ]);
  return { EMAIL, SMS };
}

export async function setProviderMode(
  channel: ChannelType,
  mode: ProviderMode
): Promise<void> {
  await redis.set(getKey(channel), mode);
}
