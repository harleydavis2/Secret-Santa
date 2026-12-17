import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

// Point the whole test run at an isolated test database.
export default async function globalSetup() {
  const base = process.env.DATABASE_URL ?? "postgresql://santa:santa@localhost:5433/secret_santa";
  const testUrl = base.replace(/\/[^/?]+(\?|$)/, "/secret_santa_test$1");
  const adminUrl = base.replace(/\/[^/?]+(\?|$)/, "/postgres$1");
  process.env.DATABASE_URL = testUrl;

  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query("CREATE DATABASE secret_santa_test");
  } catch {
    // already exists
  }
  await admin.end();

  const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  execSync("npx prisma db push --skip-generate --accept-data-loss", {
    cwd: serverDir,
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: "inherit"
  });
}
