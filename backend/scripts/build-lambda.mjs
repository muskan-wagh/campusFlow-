import { build } from "esbuild";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outdir = path.join(backendRoot, "dist-lambda");

await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });

await build({
  absWorkingDir: backendRoot,
  entryPoints: {
    health: "src/handlers/health.ts",
    me: "src/handlers/me.ts",
    "student-profile": "src/handlers/student-profile.ts",
    "resume-files": "src/handlers/resume-files.ts",
    "core-api": "src/handlers/core-api.ts",
    ws: "src/handlers/ws.ts",
  },
  outdir,
  bundle: true,
  platform: "node",
  target: "node24",
  format: "cjs",
  sourcemap: true,
  sourcesContent: false,
  legalComments: "none",
  logLevel: "info",
});

await writeFile(
  path.join(outdir, "package.json"),
  JSON.stringify({ name: "campusflow-lambda", version: "0.1.0", private: true, type: "commonjs" }, null, 2),
);

console.log(`Lambda bundles written to ${path.relative(process.cwd(), outdir)}`);
