import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import notificationsRouter from "./routes/notifications";
import providersRouter from "./routes/providers";
import queueRouter from "./routes/queue";

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const rawOrigins = process.env.CLIENT_URL || "http://localhost:5173";
const allowedOrigins = rawOrigins
  .split(",")
  .map((s) => s.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.use("/api/notifications", notificationsRouter);
app.use("/api/providers", providersRouter);
app.use("/api/queue", queueRouter);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ message: "Not found" });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ message: "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`API server listening on http://localhost:${PORT}`);
});
