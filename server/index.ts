import { createApp } from "./src/app.js";

// Vercel serverless entrypoint: export the app; no listen() here.
// The standalone entrypoint for other hosts is src/server.ts.
const app = createApp();
export default app;
