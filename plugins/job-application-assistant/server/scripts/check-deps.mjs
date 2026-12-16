// Dependency and supply-chain check (U1-SEC-7, U1-SEC-8, U1-SEC-10, U1-COMP-3; nfr-design-patterns.md
// 5.5 and section 7). Fails when a version in package.json is not exact, when the runtime
// dependencies hold anything but the allowlist, when the bundle contains a prohibited package
// (tech-env.md) or a native module, or when a workflow file uses an Action without a full commit
// SHA, a "-latest" runner label or an inexact Node version. Run after `npm run build`.
// U6-SEC-4: also fails when a file under server/demo/ is an input of the plugin bundle.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Runtime dependencies allowed in package.json (U1-SEC-10). */
export const RUNTIME_ALLOWLIST = ["@modelcontextprotocol/sdk", "zod"];

/** Packages tech-env.md prohibits inside the plugin, by exact name or by scope ("@scope/"). */
export const PROHIBITED = [
  // Native database modules: node:sqlite is built in.
  "better-sqlite3",
  "sqlite3",
  "libsql",
  "@libsql/",
  "duckdb",
  "@duckdb/",
  // Browser automation: browser control goes through Claude in Chrome.
  "puppeteer",
  "puppeteer-core",
  "selenium-webdriver",
  "playwright",
  "playwright-core",
  "@playwright/",
  // Model SDKs: Claude Code provides the model.
  "openai",
  "@anthropic-ai/",
  // HTTP clients: fetch is built in, and the server opens no connections.
  "axios",
  "node-fetch",
  // Scraping libraries.
  "cheerio",
  "jsdom",
  "linkedin-api",
];

const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const FULL_SHA = /^[0-9a-f]{40}$/;

/** Problems with package.json: inexact versions and runtime dependencies outside the allowlist. */
export function checkPackage(pkg) {
  const problems = [];
  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ]) {
    for (const [name, version] of Object.entries(pkg[field] ?? {})) {
      if (typeof version !== "string" || !EXACT_VERSION.test(version)) {
        problems.push(
          `package.json ${field}: ${name} has version "${String(version)}", which is not exact.`,
        );
      }
    }
  }
  for (const name of Object.keys(pkg.dependencies ?? {})) {
    if (!RUNTIME_ALLOWLIST.includes(name)) {
      problems.push(
        `package.json dependencies: ${name} is not an allowed runtime dependency.`,
      );
    }
  }
  for (const field of [
    "optionalDependencies",
    "bundledDependencies",
    "bundleDependencies",
  ]) {
    if (pkg[field] !== undefined)
      problems.push(`package.json: ${field} is not allowed.`);
  }
  return problems;
}

/** The package a bundle input path belongs to, or null for our own sources. */
export function packageOf(inputPath) {
  const parts = inputPath.split(/[\\/]/);
  const i = parts.lastIndexOf("node_modules");
  if (i < 0 || i + 1 >= parts.length) return null;
  const first = parts[i + 1];
  if (first === undefined) return null;
  return first.startsWith("@") && parts[i + 2] !== undefined
    ? `${first}/${parts[i + 2]}`
    : first;
}

export function isProhibited(name) {
  return PROHIBITED.some((p) =>
    p.endsWith("/") ? name.startsWith(p) : name === p,
  );
}

/** U6-SEC-4: a demo program file (server/demo/), which must never reach the plugin bundle. */
export function isDemoInput(inputPath) {
  return inputPath.split(/[\\/]/)[0] === "demo";
}

/**
 * Problems with esbuild's metafile: prohibited packages, native modules or demo files inside
 * the bundle. Input paths are relative to server/, as esbuild writes them.
 */
export function checkMetafile(meta) {
  const problems = [];
  const seen = new Set();
  for (const input of Object.keys(meta.inputs ?? {})) {
    if (isDemoInput(input))
      problems.push(`bundle: ${input} is a demo file (U6-SEC-4).`);
    if (input.endsWith(".node"))
      problems.push(`bundle: ${input} is a native module.`);
    const name = packageOf(input);
    if (name !== null && isProhibited(name) && !seen.has(name)) {
      seen.add(name);
      problems.push(`bundle: ${name} is a prohibited package (tech-env.md).`);
    }
  }
  return problems;
}

const stripComment = (line) => {
  const i = line.search(/(^|\s)#/);
  return i < 0 ? line : line.slice(0, i);
};
const unquote = (v) => v.trim().replace(/^["']|["']$/g, "");

/** Problems with one workflow file: unpinned Actions, "-latest" runners, inexact Node versions. */
export function checkWorkflow(text, file) {
  const problems = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = stripComment(raw);
    const where = `${file}:${index + 1}`;
    const uses = /^\s*(?:-\s+)?uses:\s*(\S+)/.exec(line);
    if (uses?.[1] !== undefined) {
      const ref = unquote(uses[1]);
      if (!ref.startsWith("./")) {
        const at = ref.lastIndexOf("@");
        const sha = at < 0 ? "" : ref.slice(at + 1);
        if (!FULL_SHA.test(sha))
          problems.push(`${where}: ${ref} is not pinned to a full commit SHA.`);
      }
    }
    if (/-latest\b/.test(line))
      problems.push(
        `${where}: a runner label ending in -latest is not allowed.`,
      );
    const node = /^\s*(?:-\s+)?(node|node-version):\s*(.+)$/.exec(line);
    if (node?.[2] !== undefined) {
      const value = node[2].trim();
      if (value.startsWith("${{")) return; // A matrix value, checked where the matrix lists it.
      const list = value.startsWith("[")
        ? value.replace(/^\[|\]$/g, "").split(",")
        : [value];
      for (const v of list.map(unquote)) {
        if (!/^\d+\.\d+\.\d+$/.test(v))
          problems.push(`${where}: Node version "${v}" is not exact.`);
      }
    }
  });
  return problems;
}

function main() {
  const serverDir = fileURLToPath(new URL("..", import.meta.url));
  const repoDir = join(serverDir, "..", "..", "..");
  const problems = [];

  const pkg = JSON.parse(readFileSync(join(serverDir, "package.json"), "utf8"));
  problems.push(...checkPackage(pkg));
  if (!existsSync(join(serverDir, "package-lock.json")))
    problems.push("package-lock.json is missing.");

  const metaPath = join(serverDir, ".build", "meta.json");
  if (existsSync(metaPath)) {
    problems.push(...checkMetafile(JSON.parse(readFileSync(metaPath, "utf8"))));
  } else {
    problems.push(".build/meta.json is missing: run npm run build first.");
  }

  const workflows = join(repoDir, ".github", "workflows");
  const files = existsSync(workflows)
    ? readdirSync(workflows).filter((f) => /\.ya?ml$/.test(f))
    : [];
  if (files.length === 0)
    problems.push(".github/workflows has no workflow files.");
  for (const f of files) {
    problems.push(
      ...checkWorkflow(
        readFileSync(join(workflows, f), "utf8"),
        `.github/workflows/${f}`,
      ),
    );
  }

  if (problems.length > 0) {
    process.stderr.write(
      `Dependency check failed:\n${problems.map((p) => `- ${p}`).join("\n")}\n`,
    );
    process.exitCode = 1;
  } else {
    process.stdout.write(
      `Dependency check passed (${files.length} workflow files).\n`,
    );
  }
}

if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href
)
  main();
