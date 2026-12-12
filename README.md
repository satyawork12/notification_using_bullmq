# Scheduled Multi-Channel Notification & Fallback Engine

A full-stack notification scheduling service supporting immediate and delayed `EMAIL` / `SMS` delivery, automatic channel fallback, atomic cancel/reschedule operations, and live BullMQ queue monitoring.

## Live Deployment (Railway)

- **Frontend App:** https://client-production-df5b9a95.up.railway.app
- **Backend API:** https://api-production-6f5336a0.up.railway.app
- **API Health Check:** https://api-production-6f5336a0.up.railway.app/api/health

## Tech Stack

- **Frontend:** React, TypeScript, Vite, TanStack Query, Axios, Tailwind CSS
- **Backend API:** Node.js, Express, TypeScript, Zod
- **Queue & Shared State:** BullMQ, Redis (`ioredis`)
- **Database:** MySQL / MariaDB, Prisma ORM (`@prisma/adapter-mariadb`)

## Project Structure

```text
├── client/             # React + Vite frontend
├── server/             # Express API + separate BullMQ Worker
├── schema.sql          # Standalone MySQL schema (notifications & delivery_attempts)
└── ARCHITECTURE.md     # Architecture diagrams, failure boundaries & recovery design
```

## Features

- **Schedule & Delay:** Send immediately or delay delivery by `X` seconds (`POST /api/notifications` returns `202 Accepted`).
- **Automatic Fallback:** Retries on a configured fallback channel (`EMAIL ↔ SMS`) if the primary channel fails.
- **Burst Testing & Rate Limiting:** 1-click **Burst 15 Test** schedules 15 jobs processed by a rate-limited worker (`concurrency: 3`, `max: 5 / 1s`).
- **Mock Provider Control Panel:** Toggle `EMAIL` and `SMS` between `HEALTHY` (~300ms), `SLOW` (~2.5s), and `FAIL_503` (persisted in Redis across API and Worker).
- **Safe Cancel & Reschedule:** Uses atomic conditional SQL updates (`WHERE id = ? AND status = 'SCHEDULED'`) and updates BullMQ jobs.
- **Live Queue Dashboard:** Real-time `waiting`, `delayed`, `active`, `completed`, and `failed` counts plus filterable notifications and per-attempt delivery logs.

## Local Setup

### Prerequisites
- Node.js 20+
- MySQL (or MariaDB) running locally
- Redis running on `127.0.0.1:6379`

### 1. Start Redis
Quickest way using Docker (Windows, macOS, Linux):
```bash
docker run -d --name redis-notifications -p 6379:6379 redis:7-alpine
```
*(Or natively: `brew services start redis` on macOS, or `sudo apt install redis-server && sudo service redis-server start` on Ubuntu/WSL.)*

### 2. Backend (`server`)
```bash
cd server
npm install
cp .env.example .env
# Update DATABASE_URL and DB credentials in .env

npx prisma migrate dev --name init
npx prisma generate
```

### 3. Frontend (`client`)
```bash
cd client
npm install
cp .env.example .env
```

### 4. Run Locally (3 Terminals)
```bash
# Terminal 1 - Express API (http://localhost:5000)
cd server
npm run dev:api

# Terminal 2 - BullMQ Worker (separate process)
cd server
npm run dev:worker

# Terminal 3 - React Frontend (http://localhost:5173)
cd client
npm run dev
```

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | API health check |
| `GET` | `/api/notifications` | List notifications with attempt logs (`?status=&channel=`) |
| `POST` | `/api/notifications` | Validate, persist `SCHEDULED`, enqueue job (`202 Accepted`) |
| `POST` | `/api/notifications/burst` | Queue 15 test notifications (`202 Accepted`) |
| `POST` | `/api/notifications/:id/cancel` | Atomically cancel a `SCHEDULED` notification |
| `PATCH` | `/api/notifications/:id/reschedule` | Atomically reschedule a `SCHEDULED` notification |
| `GET` | `/api/providers` | Get current `EMAIL` / `SMS` mock provider modes |
| `PUT` | `/api/providers/:channel` | Set provider mode (`HEALTHY`, `SLOW`, `FAIL_503`) |
| `GET` | `/api/queue/metrics` | Live BullMQ queue counts |

## Architecture & Reliability

See [ARCHITECTURE.md](./ARCHITECTURE.md) for system diagrams, the notification state machine, crash-recovery guarantees, and production hardening notes.
