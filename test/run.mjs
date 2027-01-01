// Starts the real Worker runtime locally on a throwaway database, runs the tests against it, then stops it.
import { spawn, spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = process.env.HUB_TEST_PORT ?? "8799";
const state = path.join(root, "test/.out", `state-${port}`);
const key = "test-passphrase-123456";
const wrangler = path.join(root, "node_modules/.bin/wrangler");

rmSync(state, { recursive: true, force: true });
const mig = spawnSync(wrangler, ["d1", "migrations", "apply", "ai-hub", "--local", "--persist-to", state], {
  cwd: root,
  encoding: "utf8",
  env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
});
if (mig.status !== 0) {
  console.error(mig.stdout, mig.stderr);
  process.exit(1);
}

const dev = spawn(
  wrangler,
  ["dev", "--local", "--port", port, "--ip", "127.0.0.1", "--persist-to", state, "--var", `HUB_OWNER_KEY:${key}`, "--show-interactive-dev-session=false"],
  { cwd: root, env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" }, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "";
dev.stdout.on("data", (d) => (log += d));
dev.stderr.on("data", (d) => (log += d));

const base = `http://127.0.0.1:${port}`;
async function ready() {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`${base}/api/session`);
      if (r.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

let code = 1;
try {
  if (!(await ready())) {
    console.error("The hub didn't start.\n" + log);
  } else if (process.argv.includes("--serve")) {
    console.log(`Hub running at ${base} (passphrase: ${key}). Ctrl+C to stop.`);
    await new Promise((r) => process.on("SIGINT", r).on("SIGTERM", r));
    code = 0;
  } else {
    const files = process.argv.slice(2).filter((a) => !a.startsWith("--"));
    const t = spawnSync(process.execPath, ["--test", "--test-concurrency=1", ...(files.length ? files : ["test/hub.test.mjs"])], {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, HUB_URL: base, HUB_KEY: key },
    });
    code = t.status ?? 1;
    if (code !== 0 && process.env.HUB_TEST_LOG) console.error(log);
  }
} finally {
  dev.kill("SIGTERM");
}
process.exit(code);
