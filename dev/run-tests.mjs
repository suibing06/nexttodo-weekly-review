// Runs unit tests and every browser smoke check against a local server on a free port.
// On Windows it kills the whole process tree so no python server is left behind.
import { spawn, execFileSync } from "node:child_process";

const port = String(9000 + Math.floor(Math.random() * 800));
const server = spawn("python", ["-m", "http.server", port, "--directory", "."], { stdio: "ignore" });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(700);

const scripts = [
  "dev/test-settings.mjs",
  "dev/test-report.mjs",
  "dev/test-panel.mjs",
];
let failed = false;
try {
  execFileSync("node", ["dev/make-test.mjs"], { stdio: "inherit" });
  // Unit tests first.
  try {
    execFileSync("node", ["--test", "test/*.test.ts"], { stdio: "inherit", shell: true });
  } catch {
    failed = true;
  }
  for (const s of scripts) {
    try {
      execFileSync("node", [s], { stdio: "inherit", env: { ...process.env, WEEKLY_PORT: port } });
    } catch {
      failed = true;
    }
  }
} finally {
  if (process.platform === "win32") {
    try {
      execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
    } catch {
      // already gone
    }
  } else {
    server.kill();
  }
}
process.exit(failed ? 1 : 0);
