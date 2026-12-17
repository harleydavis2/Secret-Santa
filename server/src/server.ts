import path from "node:path";
import fs from "node:fs";
import express from "express";
import { createApp } from "./app.js";
import { config } from "./config.js";

const app = createApp();

// Serve the built frontend in production (single-service deployment).
// Run from the server/ directory: client build sits at ../client/dist.
const clientDist = path.resolve(process.cwd(), "../client/dist");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
}

app.listen(config.port, () => {
  console.log(`Secret Santa server listening on http://localhost:${config.port}`);
});
