import axios from "axios";

export type Channel = "EMAIL" | "SMS";
export type ProviderMode = "HEALTHY" | "SLOW" | "FAIL_503";
export type Status = "SCHEDULED" | "PROCESSING" | "DELIVERED" | "FAILED" | "CANCELLED";

export interface Attempt {
  id: number;
  channel: Channel;
  attemptNumber: number;
  status: "SUCCESS" | "FAILED";
  latencyMs: number;
  errorMessage: string | null;
}

export interface NotificationItem {
  id: number;
  recipient: string;
  message: string;
  primaryChannel: Channel;
  fallbackChannel: Channel | null;
  status: Status;
  attempts: Attempt[];
}

export interface QueueMetrics {
  waiting: number;
  delayed: number;
  active: number;
  completed: number;
  failed: number;
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
});

export const apiClient = {
  getNotifications: async (status: string, channel: string) => {
    const res = await api.get<NotificationItem[]>("/notifications", {
      params: { status: status || undefined, channel: channel || undefined },
    });
    return res.data;
  },
  createNotification: async (body: {
    recipient: string;
    message: string;
    primaryChannel: Channel;
    fallbackChannel: Channel | null;
    delaySeconds: number;
  }) => (await api.post("/notifications", body)).data,
  burst: async () => (await api.post("/notifications/burst")).data,
  cancel: async (id: number) => (await api.post(`/notifications/${id}/cancel`)).data,
  reschedule: async (id: number, delaySeconds: number) =>
    (await api.patch(`/notifications/${id}/reschedule`, { delaySeconds })).data,
  getProviders: async () =>
    (await api.get<Record<Channel, ProviderMode>>("/providers")).data,
  setProvider: async (channel: Channel, mode: ProviderMode) =>
    (await api.put<Record<Channel, ProviderMode>>(`/providers/${channel}`, { mode })).data,
  getMetrics: async () => (await api.get<QueueMetrics>("/queue/metrics")).data,
};
