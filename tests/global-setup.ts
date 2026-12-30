import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";

const TEST_DB_FILE = path.resolve(process.cwd(), "prisma", "test-integration.db");

/** Create an empty schema in a throwaway SQLite file before the test run. */
export default function setup() {
  for (const file of [TEST_DB_FILE, `${TEST_DB_FILE}-journal`]) {
    rmSync(file, { force: true });
  }

  execSync("prisma db push --force-reset --skip-generate", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: "file:./test-integration.db" },
  });

  return () => {
    for (const file of [TEST_DB_FILE, `${TEST_DB_FILE}-journal`]) {
      rmSync(file, { force: true });
    }
  };
}
