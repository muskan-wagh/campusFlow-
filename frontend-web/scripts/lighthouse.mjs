// Reproducible Lighthouse harness for the production build.
// Runs each route 3 times and reports the median mobile performance score to
// reduce run-to-run variance on shared/virtualised machines.
// Usage: pnpm --filter frontend-web build && pnpm --filter frontend-web lighthouse
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, ".lighthouse");
const port = 3100;
const base = `http://127.0.0.1:${port}`;
const target = Number(process.env.LIGHTHOUSE_MIN ?? 85);
const runsPerRoute = Number(process.env.LIGHTHOUSE_RUNS ?? 3);

mkdirSync(outDir, { recursive: true });

const server = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
  cwd: root,
  stdio: ["ignore", "pipe", "pipe"],
});
server.stdout.on("data", () => {});
server.stderr.on("data", () => {});

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`${base}/login`, { signal: AbortSignal.timeout(2000) });
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("Next.js production server did not start");
}

function runLighthouse(name, url, run) {
  return new Promise((res, reject) => {
    const out = resolve(outDir, `${name}-${run}.json`);
    const proc = spawn(
      "node",
      [
        "node_modules/lighthouse/cli/index.js",
        url,
        "--quiet",
        "--chrome-flags=--headless --no-sandbox --disable-gpu --disable-dev-shm-usage",
        "--only-categories=performance",
        "--output=json",
        `--output-path=${out}`,
      ],
      { cwd: root, stdio: ["ignore", "pipe", "pipe"] },
    );
    let stderr = "";
    proc.stderr.on("data", (chunk) => (stderr += chunk));
    proc.on("close", (code) => {
      if (code !== 0) return reject(new Error(`Lighthouse failed for ${name}: ${stderr}`));
      const report = JSON.parse(readFileSync(out, "utf8"));
      res(Math.round(report.categories.performance.score * 100));
    });
  });
}

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

try {
  await waitForServer();
  const results = [];
  for (const [name, path] of [["landing", "/"], ["login", "/login"]]) {
    const scores = [];
    for (let run = 1; run <= runsPerRoute; run++) {
      scores.push(await runLighthouse(name, `${base}${path}`, run));
    }
    results.push({ name, scores, median: median(scores) });
  }
  console.log("\nLighthouse (mobile, production build):");
  for (const r of results) {
    console.log(`  ${r.name.padEnd(8)} median ${r.median}  (runs: ${r.scores.join(", ")})`);
  }
  const failed = results.filter((r) => r.median < target);
  if (failed.length) {
    console.error(`Median below target ${target}: ${failed.map((f) => f.name).join(", ")}`);
    process.exitCode = 1;
  }
} finally {
  server.kill("SIGTERM");
}
