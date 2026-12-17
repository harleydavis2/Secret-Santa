import express from "express";
import helmet from "helmet";
import { sessionMiddleware } from "./middleware/session.js";
import { errorHandler } from "./middleware/errors.js";
import { publicRouter } from "./routes/public.js";
import { participantRouter } from "./routes/participant.js";
import { adminRouter } from "./routes/admin.js";

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(express.json({ limit: "2mb" }));
  app.use(sessionMiddleware);

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  app.use("/api", publicRouter);
  app.use("/api", participantRouter);
  app.use("/api", adminRouter);

  app.use(errorHandler);
  return app;
}
