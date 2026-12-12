import { Fragment, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, type Channel, type ProviderMode, type Status } from "./api";

const STATUS_COLOR: Record<Status, string> = {
  SCHEDULED: "bg-blue-100 text-blue-800",
  PROCESSING: "bg-yellow-100 text-yellow-800",
  DELIVERED: "bg-green-100 text-green-800",
  FAILED: "bg-red-100 text-red-800",
  CANCELLED: "bg-gray-200 text-gray-700",
};

const MODE_COLOR: Record<ProviderMode, string> = {
  HEALTHY: "bg-green-600 text-white",
  SLOW: "bg-yellow-500 text-white",
  FAIL_503: "bg-red-600 text-white",
};

export function Dashboard() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [openLogsId, setOpenLogsId] = useState<number | null>(null);

  const providers = useQuery({
    queryKey: ["providers"],
    queryFn: apiClient.getProviders,
    refetchInterval: 3000,
  });

  const metrics = useQuery({
    queryKey: ["metrics"],
    queryFn: apiClient.getMetrics,
    refetchInterval: 1000,
  });

  const notifications = useQuery({
    queryKey: ["notifications", statusFilter, channelFilter],
    queryFn: () => apiClient.getNotifications(statusFilter, channelFilter),
    refetchInterval: 1500,
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["notifications"] });
    qc.invalidateQueries({ queryKey: ["metrics"] });
  };

  const setMode = useMutation({
    mutationFn: ({ ch, mode }: { ch: Channel; mode: ProviderMode }) =>
      apiClient.setProvider(ch, mode),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["providers"] }),
  });

  const cancel = useMutation({ mutationFn: apiClient.cancel, onSuccess: refresh });
  const reschedule = useMutation({
    mutationFn: ({ id, sec }: { id: number; sec: number }) => apiClient.reschedule(id, sec),
    onSuccess: refresh,
  });

  return (
    <div className="space-y-6">
      <div className="bg-white p-4 rounded border space-y-3">
        <h2 className="font-semibold text-lg">Mock Provider Control Panel</h2>
        {(["EMAIL", "SMS"] as Channel[]).map((ch) => (
          <div key={ch} className="flex items-center justify-between border p-2.5 rounded">
            <span className="font-medium text-sm">{ch}</span>
            <div className="flex gap-2">
              {(["HEALTHY", "SLOW", "FAIL_503"] as ProviderMode[]).map((mode) => {
                const isActive = providers.data?.[ch] === mode;
                return (
                  <button
                    key={mode}
                    onClick={() => setMode.mutate({ ch, mode })}
                    className={`px-3 py-1 text-xs rounded border cursor-pointer ${
                      isActive ? MODE_COLOR[mode] : "bg-gray-50"
                    }`}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white p-4 rounded border">
        <h2 className="font-semibold text-lg mb-3">BullMQ Queue Metrics</h2>
        <div className="grid grid-cols-5 gap-2 text-center">
          {(["waiting", "delayed", "active", "completed", "failed"] as const).map((key) => (
            <div key={key} className="bg-gray-50 border rounded p-2">
              <div className="text-xs text-gray-500 uppercase">{key}</div>
              <div className="text-xl font-bold">{metrics.data?.[key] ?? 0}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white p-4 rounded border space-y-3">
        <div className="flex justify-between items-center">
          <h2 className="font-semibold text-lg">Notifications</h2>
          <div className="flex gap-2 text-sm">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border rounded px-2 py-1"
            >
              <option value="">All Status</option>
              <option value="SCHEDULED">SCHEDULED</option>
              <option value="PROCESSING">PROCESSING</option>
              <option value="DELIVERED">DELIVERED</option>
              <option value="FAILED">FAILED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="border rounded px-2 py-1"
            >
              <option value="">All Channels</option>
              <option value="EMAIL">EMAIL</option>
              <option value="SMS">SMS</option>
            </select>
          </div>
        </div>

        {notifications.isLoading && <p className="text-sm text-gray-500">Loading...</p>}
        {notifications.isError && <p className="text-sm text-red-600">Failed to load data.</p>}

        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b text-gray-600">
              <th className="py-2">ID</th>
              <th>Recipient</th>
              <th>Channels</th>
              <th>Status</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {notifications.data?.map((n) => (
              <Fragment key={n.id}>
                <tr className="border-b">
                  <td className="py-2">#{n.id}</td>
                  <td>
                    <div>{n.recipient}</div>
                    <div className="text-xs text-gray-500">{n.message}</div>
                  </td>
                  <td className="text-xs">
                    {n.primaryChannel}
                    {n.fallbackChannel ? ` → ${n.fallbackChannel}` : ""}
                  </td>
                  <td>
                    <span className={`px-2 py-0.5 rounded text-xs ${STATUS_COLOR[n.status]}`}>
                      {n.status}
                    </span>
                  </td>
                  <td className="text-right space-x-1.5">
                    <button
                      onClick={() => setOpenLogsId(openLogsId === n.id ? null : n.id)}
                      className="px-2 py-1 text-xs border rounded cursor-pointer"
                    >
                      Logs ({n.attempts.length})
                    </button>
                    {n.status === "SCHEDULED" && (
                      <>
                        <button
                          onClick={() => {
                            const sec = Number(prompt("Delay seconds from now:", "15"));
                            if (!Number.isNaN(sec) && sec >= 0) reschedule.mutate({ id: n.id, sec });
                          }}
                          className="px-2 py-1 text-xs border border-blue-400 text-blue-700 rounded cursor-pointer"
                        >
                          Reschedule
                        </button>
                        <button
                          onClick={() => cancel.mutate(n.id)}
                          className="px-2 py-1 text-xs border border-red-400 text-red-700 rounded cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </td>
                </tr>

                {openLogsId === n.id && (
                  <tr className="bg-gray-50 border-b">
                    <td colSpan={5} className="p-2 text-xs space-y-1">
                      {n.attempts.length === 0 && (
                        <span className="text-gray-500">No attempts yet.</span>
                      )}
                      {n.attempts.map((a) => (
                        <div key={a.id} className="flex justify-between bg-white p-2 border rounded">
                          <span>
                            #{a.attemptNumber} {a.channel} — <b>{a.status}</b>
                            {a.errorMessage ? ` (${a.errorMessage})` : ""}
                          </span>
                          <span>{a.latencyMs}ms</span>
                        </div>
                      ))}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
