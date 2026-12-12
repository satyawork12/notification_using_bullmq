# System Architecture & Reliability

## 1. Architecture & Data Flow

```mermaid
flowchart LR
  UI[React UI] -->|Axios + React Query| API[Express API]
  API -->|Save SCHEDULED / Cancel / Reschedule| DB[(MySQL)]
  API -->|Add Delayed / Immediate Job| Q[(Redis - BullMQ)]
  API -->|Set EMAIL/SMS Mode| R[(Redis Keys)]

  Q -->|Pick Job| W[Separate Worker]
  R -->|Read Provider Mode| W
  W -->|Try Primary / Fallback| MP[Mock Providers]
  W -->|Log Attempts & Final Status| DB
```

### Notification State Machine

```mermaid
stateDiagram-v2
  [*] --> SCHEDULED: POST /api/notifications (202)
  SCHEDULED --> SCHEDULED: PATCH /reschedule (atomic update + new job)
  SCHEDULED --> CANCELLED: POST /cancel (atomic update + remove job)
  SCHEDULED --> PROCESSING: Worker claims job
  PROCESSING --> DELIVERED: Primary ok OR Fallback ok
  PROCESSING --> FAILED: Primary failed (no fallback) OR Both failed
```

### Where Partial Failures Can Happen
1. **API crash between MySQL and Redis:** The row is saved as `SCHEDULED` in MySQL, but the API crashes before `notificationQueue.add()` finishes.
2. **Cancel/Reschedule vs Worker race:** A user clicks Cancel right as a delayed job's timer expires and the Worker picks it up.
3. **Crash right after sending:** The Worker sends the Email/SMS to the provider, then crashes before writing `DELIVERED` to MySQL.
4. **Redis restart without persistence:** Delayed BullMQ jobs in Redis are lost, leaving rows stuck in `SCHEDULED` in MySQL.

---

## 2. Delivery Guarantees & Crash Recovery

### a. Post-Delivery Crash (Avoiding Duplicate Sends)
If the worker delivers a real Email/SMS and crashes before updating MySQL to `DELIVERED`, BullMQ will retry the stalled job. To minimize duplicate sends:
- **Pass an idempotency key** (like `notif-${id}-${channel}`) to the provider API so the provider ignores duplicate requests with the same key.
- **Check `delivery_attempts` before sending:** If a `SUCCESS` attempt is already logged for that notification, skip calling the provider and just update the notification to `DELIVERED`.
- **Set a safe `lockDuration`** in BullMQ (longer than the provider's HTTP timeout) so slow responses don't trigger early retries.

### b. Dual-Write & Race Safety
- **SQL saved `SCHEDULED`, API crashed before Redis enqueue:**
  - That notification sits in MySQL as `SCHEDULED` with no job in BullMQ, so it will never run.
  - Right now, if `queue.add()` throws while the API is still up, I catch the error, mark it `FAILED`, and return `503`.
  - In production, I would fix this with a **background sweeper** (cron job that checks `status = 'SCHEDULED' AND scheduled_at < NOW() - 1 min` and re-enqueues missing jobs) or a **transactional outbox** table.
- **Why atomic conditional SQL updates matter for Cancel/Reschedule:**
  - If I first did `SELECT status` in JS and then `UPDATE`, the Worker could claim and send the message in between those two queries—and Cancel would overwrite `DELIVERED` with `CANCELLED`.
  - Instead, both Cancel/Reschedule and the Worker use `updateMany` with `where: { id, status: "SCHEDULED" }`. MySQL locks the row so only one wins; the loser sees `count === 0` and safely backs off (`409` from API, or early return in Worker).

---

## 3. Provider Outages & Production Readiness

### Keeping One Bad Channel From Blocking Others
- **Separate queues per channel:** Run one queue/worker for `EMAIL` and another for `SMS` (`notifications:email`, `notifications:sms`). That way, a 2.5s slow `EMAIL` provider never fills up worker slots needed by `SMS`.
- **Timeouts & circuit breaker:** Add strict HTTP timeouts (e.g., 5s) on provider requests, and if `EMAIL` keeps returning `503`, trip a circuit breaker in Redis to skip straight to `fallbackChannel` (`SMS`) or pause the `EMAIL` queue briefly.
- **Important Redis settings for BullMQ:**
  - `maxmemory-policy noeviction` so Redis never drops queue/lock keys when RAM gets full.
  - **Persistence (AOF / RDB)** enabled so delayed jobs survive a Redis restart.
  - **Job cleanup** (`removeOnComplete` / `removeOnFail` with count/age limits) so old jobs don't fill up Redis memory.

### Monitoring, Alerts & Shortcuts Taken (4-Hour Scope)
- **Logs, metrics & alerts I'd add:**
  - JSON logs containing `notificationId`, `channel`, `attemptNumber`, `latencyMs`, and `error`.
  - Metrics for queue depth (`waiting`, `delayed`, `active`), failure rate, fallback rate, and provider latency.
  - Alerts if jobs stay `SCHEDULED` past `scheduled_at + 60s` (stuck jobs) or if `503` error rate spikes.
- **Shortcuts I took for this 4-hour build (and how I'd clean them up):**
  - Used **one shared BullMQ queue** (`notifications`) → would split into separate `email` and `sms` queues.
  - Kept `removeOnComplete: false` / `removeOnFail: false` so dashboard counters stay visible → would add TTL/count limits in production.
  - Used `attempts: 1` and fell back right away → would add 2–3 retries with exponential backoff before falling back.
  - Used simple 1s–3s React Query polling → would switch to SSE/WebSockets for larger scale.
  - No outbox/sweeper yet for SQL-before-Redis crashes → would add a cron sweeper.
