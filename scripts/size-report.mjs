// Bundle size per published package entry point, from the built `dist/` output.
//
//   node scripts/size-report.mjs            report, and fail when an entry exceeds its budget
//   node scripts/size-report.mjs --json     also write size-report.json
//   node scripts/size-report.mjs --update   rewrite size-limits.json from the current sizes
//
// Two sizes per entry, both minified:
// - "own": the package's code only (every bare import is external). Budgets apply to this one,
//   because it is what a change in this repo controls.
// - "with deps": what the entry adds to an app that already has the framework and the other
//   Lexion packages: third-party dependencies (ProseMirror, markdown-it…) are bundled,
//   `@lexion-rte/*` packages and peer dependencies stay external.
//
// In GitHub Actions the table is appended to the job summary ($GITHUB_STEP_SUMMARY).
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { brotliCompressSync, gzipSync, constants as zlib } from "node:zlib";

import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
const packagesDir = path.join(root, "packages");
const limitsFile = path.join(root, "size-limits.json");
const args = new Set(process.argv.slice(2));

/** Budget for a measured gzip size: +10%, at least +512 B, rounded up to 100 B. */
const budgetFor = (gzip) => Math.ceil(Math.max(gzip * 1.1, gzip + 512) / 100) * 100;

const readJSON = (file) => JSON.parse(readFileSync(file, "utf8"));

const entriesOf = (pkg) => {
  const exports = pkg.exports ?? { ".": { import: pkg.main } };
  return Object.entries(exports).flatMap(([subpath, target]) => {
    const file = typeof target === "string" ? target : (target.import ?? target.default);
    return file?.endsWith(".js") ? [{ subpath, file }] : [];
  });
};

/** Marks every bare import (not `./`, `../` or absolute) external. */
const bareImportsExternal = {
  name: "bare-imports-external",
  setup(build) {
    build.onResolve({ filter: /^[^./]/ }, (args) => ({ path: args.path, external: true }));
  }
};

const bundle = async (entry, external) => {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    format: "esm",
    platform: "neutral",
    mainFields: ["module", "main"],
    conditions: ["import", "module", "default"],
    target: "es2022",
    write: false,
    logLevel: "silent",
    ...(external === "bare" ? { plugins: [bareImportsExternal] } : { external }),
    // Assets imported by adapters (CSS, fonts) are not part of the JS size.
    loader: { ".css": "empty", ".woff": "empty", ".woff2": "empty", ".ttf": "empty" }
  });
  const code = result.outputFiles[0].contents;
  return {
    min: code.byteLength,
    gzip: gzipSync(code, { level: 9 }).byteLength,
    brotli: brotliCompressSync(code, {
      params: { [zlib.BROTLI_PARAM_QUALITY]: zlib.BROTLI_MAX_QUALITY }
    }).byteLength
  };
};

const measure = async () => {
  const rows = [];
  for (const dir of readdirSync(packagesDir).sort()) {
    const pkgFile = path.join(packagesDir, dir, "package.json");
    if (!existsSync(pkgFile)) continue;
    const pkg = readJSON(pkgFile);
    if (pkg.private) continue;
    const peers = Object.keys(pkg.peerDependencies ?? {});
    for (const { subpath, file } of entriesOf(pkg)) {
      const entry = path.join(packagesDir, dir, file);
      if (!existsSync(entry)) {
        throw new Error(
          `${pkg.name}${subpath.slice(1)}: ${file} is missing. Run pnpm build first.`
        );
      }
      const name = subpath === "." ? pkg.name : `${pkg.name}${subpath.slice(1)}`;
      const own = await bundle(entry, "bare");
      const withDeps = await bundle(entry, [
        "@lexion-rte/*",
        ...peers,
        ...peers.map((peer) => `${peer}/*`)
      ]);
      rows.push({ name, own, withDeps });
    }
  }
  return rows;
};

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} kB`;

const toMarkdown = (rows, limits, failures) => {
  const lines = [
    "## Bundle size",
    "",
    "Minified. **own**: the package's code only; **with deps**: plus third-party dependencies (Lexion packages and peers excluded).",
    "",
    "| Entry | own min | own gzip | budget (gzip) | with deps min | with deps gzip | with deps brotli |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: |"
  ];
  for (const { name, own, withDeps } of rows) {
    const limit = limits[name];
    const status = limit === undefined ? "—" : `${kb(limit)}${failures.has(name) ? " ❌" : ""}`;
    lines.push(
      `| \`${name}\` | ${kb(own.min)} | ${kb(own.gzip)} | ${status} | ${kb(withDeps.min)} | ${kb(withDeps.gzip)} | ${kb(withDeps.brotli)} |`
    );
  }
  return `${lines.join("\n")}\n`;
};

const rows = await measure();

if (args.has("--update")) {
  const limits = Object.fromEntries(rows.map(({ name, own }) => [name, budgetFor(own.gzip)]));
  writeFileSync(limitsFile, `${JSON.stringify(limits, null, 2)}\n`);
  console.log(`Wrote ${path.relative(root, limitsFile)}.`);
}

const limits = existsSync(limitsFile) ? readJSON(limitsFile) : {};
const failures = new Set(
  rows
    .filter(({ name, own }) => limits[name] !== undefined && own.gzip > limits[name])
    .map((row) => row.name)
);
const report = toMarkdown(rows, limits, failures);
console.log(report);

if (args.has("--json")) {
  writeFileSync(path.join(root, "size-report.json"), `${JSON.stringify(rows, null, 2)}\n`);
}
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
}

const missing = rows.filter(({ name }) => limits[name] === undefined).map((row) => row.name);
if (missing.length > 0) {
  console.error(`No budget in size-limits.json for: ${missing.join(", ")}. Run with --update.`);
  process.exitCode = 1;
}
if (failures.size > 0) {
  console.error(
    `Over budget (own gzip): ${[...failures].join(", ")}. Shrink the change, or raise the budget in size-limits.json on purpose.`
  );
  process.exitCode = 1;
}
