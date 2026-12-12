import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, type Channel } from "./api";

export function ScheduleForm() {
  const qc = useQueryClient();
  const [recipient, setRecipient] = useState("");
  const [message, setMessage] = useState("");
  const [primary, setPrimary] = useState<Channel>("EMAIL");
  const [fallback, setFallback] = useState<Channel | "">("SMS");
  const [isDelayed, setIsDelayed] = useState(false);
  const [delaySeconds, setDelaySeconds] = useState(10);
  const [msg, setMsg] = useState("");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["notifications"] });
    qc.invalidateQueries({ queryKey: ["metrics"] });
  };

  const sendMutation = useMutation({
    mutationFn: apiClient.createNotification,
    onSuccess: (data) => {
      setMsg(`Scheduled #${data.id}`);
      setRecipient("");
      setMessage("");
      refresh();
    },
    onError: () => setMsg("Error scheduling notification"),
  });

  const burstMutation = useMutation({
    mutationFn: apiClient.burst,
    onSuccess: () => {
      setMsg("15 test notifications queued");
      refresh();
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendMutation.mutate({
      recipient,
      message,
      primaryChannel: primary,
      fallbackChannel: fallback || null,
      delaySeconds: isDelayed ? delaySeconds : 0,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white p-4 rounded border space-y-3">
      <div className="flex justify-between items-center">
        <h2 className="font-semibold text-lg">Schedule Notification</h2>
        <button
          type="button"
          onClick={() => burstMutation.mutate()}
          className="px-3 py-1 text-xs bg-gray-800 text-white rounded cursor-pointer"
        >
          {burstMutation.isPending ? "Sending..." : "Burst 15 Test"}
        </button>
      </div>

      <input
        required
        value={recipient}
        onChange={(e) => setRecipient(e.target.value)}
        placeholder="Recipient (email or phone)"
        className="w-full border rounded px-3 py-1.5 text-sm"
      />

      <textarea
        required
        rows={2}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Message body"
        className="w-full border rounded px-3 py-1.5 text-sm"
      />

      <div className="grid grid-cols-2 gap-2 text-sm">
        <select
          value={primary}
          onChange={(e) => {
            const next = e.target.value as Channel;
            setPrimary(next);
            if (fallback === next) setFallback("");
          }}
          className="border rounded px-2 py-1.5"
        >
          <option value="EMAIL">Primary: EMAIL</option>
          <option value="SMS">Primary: SMS</option>
        </select>

        <select
          value={fallback}
          onChange={(e) => setFallback(e.target.value as Channel | "")}
          className="border rounded px-2 py-1.5"
        >
          <option value="">Fallback: None</option>
          <option value="EMAIL" disabled={primary === "EMAIL"}>
            Fallback: EMAIL
          </option>
          <option value="SMS" disabled={primary === "SMS"}>
            Fallback: SMS
          </option>
        </select>
      </div>

      <div className="flex items-center gap-4 text-sm">
        <label className="flex items-center gap-1">
          <input type="radio" checked={!isDelayed} onChange={() => setIsDelayed(false)} />
          Immediate
        </label>
        <label className="flex items-center gap-1">
          <input type="radio" checked={isDelayed} onChange={() => setIsDelayed(true)} />
          Delay (sec)
        </label>
        {isDelayed && (
          <input
            type="number"
            min={1}
            value={delaySeconds}
            onChange={(e) => setDelaySeconds(Number(e.target.value))}
            className="w-20 border rounded px-2 py-1"
          />
        )}
      </div>

      {msg && <p className="text-xs text-blue-700">{msg}</p>}

      <button
        type="submit"
        disabled={sendMutation.isPending}
        className="w-full py-2 bg-blue-600 text-white rounded text-sm font-medium cursor-pointer"
      >
        {sendMutation.isPending ? "Scheduling..." : "Schedule Notification"}
      </button>
    </form>
  );
}
