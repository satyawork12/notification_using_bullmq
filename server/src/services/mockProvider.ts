import { ChannelType, getProviderMode } from "../lib/redis";

export interface SendResult {
  ok: boolean;
  latencyMs: number;
  errorMessage?: string;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function sendMockNotification(
  channel: ChannelType,
  recipient: string,
  _message: string
): Promise<SendResult> {
  const mode = await getProviderMode(channel);
  const start = Date.now();

  if (mode === "FAIL_503") {
    await wait(200);
    return {
      ok: false,
      latencyMs: Date.now() - start,
      errorMessage: `${channel} provider returned 503 Service Unavailable (${recipient})`,
    };
  }

  await wait(mode === "SLOW" ? 2500 : 300);
  return {
    ok: true,
    latencyMs: Date.now() - start,
  };
}
