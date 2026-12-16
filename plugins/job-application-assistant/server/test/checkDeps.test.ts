// Dependency check script (U1 plan step 15; U1-SEC-7, U1-SEC-8, U1-SEC-10, U1-COMP-3): one small
// fixed input per failure case, plus the real package.json and metafile.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  checkMetafile,
  checkPackage,
  checkWorkflow,
  isDemoInput,
  isProhibited,
  packageOf,
} from "../scripts/check-deps.mjs";

const SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1";
const okPackage = {
  dependencies: { "@modelcontextprotocol/sdk": "1.32.2", zod: "4.6.7" },
  devDependencies: { vitest: "5.1.2", typescript: "5.9.3" },
};

describe("package.json (U1-SEC-7, U1-SEC-10)", () => {
  it("accepts exact versions and the two runtime dependencies", () => {
    expect(checkPackage(okPackage)).toEqual([]);
    expect(checkPackage({ devDependencies: { x: "1.0.0-rc.1" } })).toEqual([]);
  });

  it.each([
    "^1.32.2",
    "~1.32.2",
    "*",
    "latest",
    ">=1.0.0",
    "1.x",
    "1.32",
    "github:a/b",
    "",
  ])("refuses the version %j", (version) => {
    const problems = checkPackage({ devDependencies: { vitest: version } });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("is not exact");
  });

  it("refuses a runtime dependency outside the allowlist", () => {
    const problems = checkPackage({
      dependencies: { ...okPackage.dependencies, axios: "1.7.9" },
    });
    expect(problems).toEqual([
      "package.json dependencies: axios is not an allowed runtime dependency.",
    ]);
  });

  it("refuses optional and bundled dependencies", () => {
    expect(checkPackage({ optionalDependencies: {} })).toEqual([
      "package.json: optionalDependencies is not allowed.",
    ]);
    expect(checkPackage({ bundleDependencies: ["zod"] })).toHaveLength(1);
  });

  it("passes on the real package.json", () => {
    const pkg = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as Record<string, unknown>;
    expect(checkPackage(pkg)).toEqual([]);
  });
});

describe("bundle contents (U1-SEC-10, U1-COMP-3)", () => {
  it("finds the package of a bundle input", () => {
    expect(packageOf("node_modules/zod/v4/core/core.js")).toBe("zod");
    expect(
      packageOf(
        "node_modules/@modelcontextprotocol/sdk/dist/esm/server/index.js",
      ),
    ).toBe("@modelcontextprotocol/sdk");
    expect(packageOf("node_modules/a/node_modules/axios/index.js")).toBe(
      "axios",
    );
    expect(packageOf("node_modules\\node-fetch\\lib\\index.js")).toBe(
      "node-fetch",
    );
    expect(packageOf("src/db.ts")).toBeNull();
  });

  it("knows prohibited names and scopes", () => {
    for (const name of [
      "better-sqlite3",
      "puppeteer",
      "openai",
      "@anthropic-ai/sdk",
      "axios",
      "node-fetch",
      "@playwright/test",
    ]) {
      expect(isProhibited(name), name).toBe(true);
    }
    for (const name of [
      "zod",
      "@modelcontextprotocol/sdk",
      "ajv",
      "axios-mock",
    ]) {
      expect(isProhibited(name), name).toBe(false);
    }
  });

  it("refuses prohibited packages and native modules, once per package", () => {
    const problems = checkMetafile({
      inputs: {
        "src/index.ts": {},
        "node_modules/axios/index.js": {},
        "node_modules/axios/lib/core.js": {},
        "node_modules/@anthropic-ai/sdk/index.mjs": {},
        "node_modules/some-addon/build/Release/addon.node": {},
      },
    });
    expect(problems).toEqual([
      "bundle: axios is a prohibited package (tech-env.md).",
      "bundle: @anthropic-ai/sdk is a prohibited package (tech-env.md).",
      "bundle: node_modules/some-addon/build/Release/addon.node is a native module.",
    ]);
  });

  it("refuses a demo file inside the bundle (U6-SEC-4)", () => {
    expect(
      checkMetafile({
        inputs: {
          "src/index.ts": {},
          "src/db.ts": {},
          "demo/score.ts": {},
          "demo\\score\\ranking.ts": {},
          "src/demo/notDemo.ts": {},
          "node_modules/demo/index.js": {},
        },
      }),
    ).toEqual([
      "bundle: demo/score.ts is a demo file (U6-SEC-4).",
      "bundle: demo\\score\\ranking.ts is a demo file (U6-SEC-4).",
    ]);
    expect(isDemoInput("demo/serve.ts")).toBe(true);
    expect(isDemoInput("demos/serve.ts")).toBe(false);
    expect(isDemoInput("test/demo/serve.test.ts")).toBe(false);
  });

  const meta = new URL("../.build/meta.json", import.meta.url);
  it.runIf(existsSync(meta))("passes on the real bundle's metafile", () => {
    const parsed = JSON.parse(readFileSync(meta, "utf8")) as {
      inputs: Record<string, unknown>;
    };
    expect(checkMetafile(parsed)).toEqual([]);
    const packages = new Set(Object.keys(parsed.inputs).map(packageOf));
    expect(packages.has("zod")).toBe(true);
    expect(packages.has("@modelcontextprotocol/sdk")).toBe(true);
  });
});

describe("workflow files (U1-SEC-8)", () => {
  const ok = [
    "jobs:",
    "  test:",
    "    runs-on: ${{ matrix.os }}",
    "    strategy:",
    "      matrix:",
    "        os: [ubuntu-26.04, windows-2025, macos-26]",
    "        node: [22.13.0, 26.15.0]",
    "    steps:",
    `      - uses: actions/checkout@${SHA} # v7.0.1`,
    `      - uses: actions/setup-node@${SHA} # v7.2.0`,
    "        with:",
    "          node-version: ${{ matrix.node }}",
    "      - uses: ./.github/actions/local",
    "      - run: npm ci # not ubuntu-latest in a comment",
  ].join("\n");

  it("accepts SHA-pinned Actions, fixed runners and exact Node versions", () => {
    expect(checkWorkflow(ok, "ci.yml")).toEqual([]);
  });

  it.each([
    ["      - uses: actions/checkout@v7", "is not pinned to a full commit SHA"],
    [
      "      - uses: actions/checkout@v7.0.1",
      "is not pinned to a full commit SHA",
    ],
    [
      `      - uses: actions/checkout@${SHA.slice(0, 7)}`,
      "is not pinned to a full commit SHA",
    ],
    ["      - uses: actions/checkout", "is not pinned to a full commit SHA"],
    [
      `      - uses: "actions/checkout@main"`,
      "is not pinned to a full commit SHA",
    ],
    ["    runs-on: ubuntu-latest", "-latest is not allowed"],
    ["        os: [ubuntu-26.04, macos-latest]", "-latest is not allowed"],
    ["          node-version: 22.x", 'Node version "22.x" is not exact'],
    ["          node-version: lts/*", 'Node version "lts/*" is not exact'],
    ["          node-version: '22'", 'Node version "22" is not exact'],
    ["        node: [22.13.0, 26]", 'Node version "26" is not exact'],
  ])("refuses %j", (line, message) => {
    const problems = checkWorkflow(`${ok}\n${line}`, "ci.yml");
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(message);
    expect(problems[0]).toMatch(/^ci\.yml:15: /);
  });
});
