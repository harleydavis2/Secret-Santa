import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { config } from "../config.js";

declare module "express-session" {
  interface SessionData {
    adminId?: string;
    participantId?: string;
    participantEventId?: string;
  }
}

const PgStore = connectPgSimple(session);

export const sessionMiddleware = session({
  store: new PgStore({
    conString: config.databaseUrl,
    tableName: "session",
    createTableIfMissing: true
  }),
  name: "santa.sid",
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProd,
    maxAge: 12 * 60 * 60 * 1000 // 12 hours, covers event day
  }
});
