// Fixture server and run folders (U6 code generation plan step 12; nfr-design-patterns.md
// sections 1.1, 1.4 and 4.2; BR-SUB-1 to BR-SUB-7, U6-SEC-1 to U6-SEC-3, U6-REL-3, U6-PERF-4).
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { request } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  createRun,
  latestRun,
  MAX_RUN,
  NoRunError,
  runName,
  runNumbers,
  RunsFullError,
} from "../../demo/runs.js";
import {
  fileStamp,
  loadAllowlist,
  main,
  MAX_BODY_BYTES,
  parseArgs,
  PortInUseError,
  SECURITY_HEADERS,
  startServer,
  writeSubmission,
  type RunningServer,
} from "../../demo/serve.js";
import { CapturedSubmissionSchema } from "../../demo/schemas.js";

const temps: string[] = [];
function temp(): string {
  const dir = mkdtempSync(join(tmpdir(), "jaa-serve-"));
  temps.push(dir);
  return dir;
}
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

type Reply = { status: number; headers: Record<string, unknown>; body: string };

/** A raw request, so paths reach the server exactly as written (fetch would normalize them). */
function send(
  base: RunningServer,
  method: string,
  path: string,
  body?: string | Buffer,
  headers: Record<string, string> = {},
): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port: base.port, method, path, headers },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
      },
    );
    req.on("error", reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

const BODY = {
  formId: "form-1",
  applicantId: "a",
  values: { "contact.email": "a@example.com", "contact.state": "New York" },
  files: { "documents.resume": { name: "resume.pdf", size: 2048 } },
  entries: { education: 1 },
};
const JSON_TYPE = { "Content-Type": "application/json" };

describe("run folders (patterns 1.1, U6-REL-2)", () => {
  it("numbers runs from 001 upward and never reuses a number", () => {
    const dir = join(temp(), "demo-results");
    expect(runNumbers(dir)).toEqual([]);
    expect(() => latestRun(dir)).toThrow(NoRunError);
    const first = createRun(dir);
    const second = createRun(dir);
    expect([first.number, second.number]).toEqual([1, 2]);
    expect(readdirSync(second.path).sort()).toEqual(["db", "submissions"]);
    expect(latestRun(dir)).toEqual(second);
    expect(runName(7)).toBe("run-007");
  });

  it("ignores other folders and files, and skips a number another start took", () => {
    const dir = temp();
    mkdirSync(join(dir, "run-004"));
    mkdirSync(join(dir, "run-12"));
    mkdirSync(join(dir, "notes"));
    writeFileSync(join(dir, "run-009"), "a file, not a run");
    expect(runNumbers(dir)).toEqual([4]);
    expect(createRun(dir).number).toBe(5);
  });

  it("stops at run 999", () => {
    const dir = temp();
    mkdirSync(join(dir, runName(MAX_RUN)));
    expect(() => createRun(dir)).toThrow(RunsFullError);
  });
});

describe("fixture server (patterns 4.2, BR-SUB)", () => {
  let server: RunningServer;
  let runDir: string;
  const lines: string[] = [];

  beforeAll(async () => {
    const run = createRun(join(temp(), "demo-results"));
    runDir = run.path;
    server = await startServer({ run, port: 0, log: (l) => lines.push(l) });
  });
  afterAll(() => server.close());
  afterEach(() => {
    lines.length = 0;
  });

  it("listens on 127.0.0.1 only, on the port the system chose (U6-SEC-1)", () => {
    const address = server.server.address();
    expect(typeof address === "object" && address?.address).toBe("127.0.0.1");
    expect(server.port).toBeGreaterThan(0);
    expect(server.url).toBe(`http://127.0.0.1:${server.port}/`);
  });

  it("serves the fixture pages with their types and the security headers (U6-SEC-2)", async () => {
    for (const [path, type] of [
      ["/", "text/html; charset=utf-8"],
      ["/form-1.html?applicant=a", "text/html; charset=utf-8"],
      ["/controls.js", "text/javascript; charset=utf-8"],
      ["/style.css", "text/css; charset=utf-8"],
    ] as const) {
      const reply = await send(server, "GET", path);
      expect(reply.status, path).toBe(200);
      expect(reply.headers["content-type"], path).toBe(type);
      for (const [name, value] of Object.entries(SECURITY_HEADERS))
        expect(reply.headers[name.toLowerCase()], `${path} ${name}`).toBe(
          value,
        );
    }
    const index = await send(server, "GET", "/");
    expect(index.body).toContain("form-1.html");
    const head = await send(server, "HEAD", "/form-2.html");
    expect([head.status, head.body]).toEqual([200, ""]);
  });

  it("answers 404 for every path outside the allowlist, with the headers too (BR-SUB-2)", async () => {
    for (const path of [
      "/forms.json",
      "/../forms.json",
      "/..%2fforms.json",
      "/%2e%2e/answer-key.json",
      "/forms/form-1.html",
      "/FORM-1.HTML",
      "/form-1.html/",
      "//form-1.html",
      "/.hidden",
      "/form-1.html%00.css",
      "/\\form-1.html",
    ]) {
      const reply = await send(server, "GET", path);
      expect(reply.status, path).toBe(404);
      expect(reply.headers["content-security-policy"], path).toBe(
        SECURITY_HEADERS["Content-Security-Policy"],
      );
      expect(reply.body, path).toBe("Not found.");
    }
  });

  it("answers 405 for other methods and other POST paths (BR-SUB-3)", async () => {
    for (const [method, path] of [
      ["PUT", "/form-1.html"],
      ["DELETE", "/submit"],
      ["POST", "/form-1.html"],
      ["POST", "/submit/"],
      ["OPTIONS", "/"],
    ] as const) {
      const reply = await send(server, method, path);
      expect(reply.status, `${method} ${path}`).toBe(405);
    }
  });

  it("writes one schema-valid file per submission, with the run and the time (BR-SUB-4)", async () => {
    const reply = await send(
      server,
      "POST",
      "/submit",
      JSON.stringify(BODY),
      JSON_TYPE,
    );
    expect(reply.status).toBe(201);
    const dir = join(runDir, "submissions");
    const files = readdirSync(dir);
    expect(files).toHaveLength(1);
    const [name] = files;
    expect(name).toMatch(/^a-form-1-\d{8}T\d{9}Z\.json$/);
    const saved = CapturedSubmissionSchema.parse(
      JSON.parse(readFileSync(join(dir, name ?? ""), "utf8")),
    );
    expect(saved).toMatchObject({ ...BODY, run: 1 });
    rmSync(join(dir, name ?? ""));
  });

  it("refuses bodies over 64 KB with 413 and writes nothing", async () => {
    const big = JSON.stringify({
      ...BODY,
      values: { "contact.email": "x".repeat(MAX_BODY_BYTES) },
    });
    const declared = await send(server, "POST", "/submit", big, JSON_TYPE);
    expect(declared.status).toBe(413);
    const chunked = await send(server, "POST", "/submit", big, {
      ...JSON_TYPE,
      "Transfer-Encoding": "chunked",
    });
    expect(chunked.status).toBe(413);
    expect(readdirSync(join(runDir, "submissions"))).toEqual([]);
  });

  it("refuses other content types (415) and bad bodies (400), naming no value", async () => {
    const plain = await send(server, "POST", "/submit", JSON.stringify(BODY), {
      "Content-Type": "text/plain",
    });
    expect(plain.status).toBe(415);
    const withCharset = await send(
      server,
      "POST",
      "/submit",
      JSON.stringify(BODY),
      {
        "Content-Type": "application/json; charset=utf-8",
      },
    );
    expect(withCharset.status).toBe(201);
    rmSync(join(runDir, "submissions"), { recursive: true });
    mkdirSync(join(runDir, "submissions"));

    const bad: [string, string][] = [
      ["not json", "{"],
      [
        "no applicant (BR-SUB-5)",
        JSON.stringify({ ...BODY, applicantId: null }),
      ],
      ["unknown applicant", JSON.stringify({ ...BODY, applicantId: "z" })],
      ["unknown form", JSON.stringify({ ...BODY, formId: "form-9" })],
      ["extra key", JSON.stringify({ ...BODY, secret: "s3cret-value" })],
      [
        "file content instead of name and size (BR-SUB-6)",
        JSON.stringify({
          ...BODY,
          files: { "documents.resume": "s3cret-value" },
        }),
      ],
    ];
    for (const [why, body] of bad) {
      const reply = await send(server, "POST", "/submit", body, JSON_TYPE);
      expect(reply.status, why).toBe(400);
      expect(reply.body, why).not.toContain("s3cret");
    }
    expect(readdirSync(join(runDir, "submissions"))).toEqual([]);
  });

  it("logs method, path and status only, never a value or the query (BR-SUB-7, U6-SEC-3)", async () => {
    const secret = {
      ...BODY,
      values: { "contact.email": "s3cret@example.com" },
    };
    await send(server, "POST", "/submit", JSON.stringify(secret), JSON_TYPE);
    await send(server, "GET", "/form-1.html?applicant=a&token=s3cret");
    await send(server, "GET", "/missing.html");
    expect(lines).toEqual([
      "POST /submit 201",
      "GET /form-1.html 200",
      "GET /missing.html 404",
    ]);
    rmSync(join(runDir, "submissions"), { recursive: true });
    mkdirSync(join(runDir, "submissions"));
  });

  it("answers 500 with a fixed message when the file cannot be written", async () => {
    rmSync(join(runDir, "submissions"), { recursive: true });
    const reply = await send(
      server,
      "POST",
      "/submit",
      JSON.stringify(BODY),
      JSON_TYPE,
    );
    expect(reply.status).toBe(500);
    expect(reply.body).toBe("The submission could not be saved. Submit again.");
    mkdirSync(join(runDir, "submissions"));
  });

  it("answers each request in under 100 ms (U6-PERF-4)", async () => {
    await send(server, "GET", "/form-2.html");
    for (const path of [
      "/form-1.html",
      "/form-2.html",
      "/controls.js",
      "/missing",
    ]) {
      const start = performance.now();
      await send(server, "GET", path);
      expect(performance.now() - start, path).toBeLessThan(100);
    }
  });
});

describe("allowlist and submission files", () => {
  it("leaves out folders, hidden files, links and other types", () => {
    const dir = temp();
    writeFileSync(join(dir, "index.html"), "<p>index</p>");
    writeFileSync(join(dir, "page.html"), "<p>page</p>");
    writeFileSync(join(dir, ".secret.html"), "hidden");
    writeFileSync(join(dir, "data.json"), "{}");
    mkdirSync(join(dir, "sub.html"));
    let linked = true;
    try {
      symlinkSync(join(dir, "page.html"), join(dir, "link.html"));
    } catch {
      linked = false; // Windows without the right to create links
    }
    const allow = loadAllowlist(dir);
    expect([...allow.keys()].sort()).toEqual([
      "/",
      "/index.html",
      "/page.html",
    ]);
    expect(allow.get("/")?.bytes.toString()).toBe("<p>index</p>");
    if (linked) expect(allow.has("/link.html")).toBe(false);
  });

  it("adds a counter on a clash in the same millisecond and never overwrites", () => {
    const dir = temp();
    const at = new Date("2026-12-16T03:15:02.123Z");
    expect(fileStamp(at)).toBe("20261216T031502123Z");
    const submission = CapturedSubmissionSchema.parse({
      ...BODY,
      run: 1,
      submittedAt: "2026-12-16T03:15:02Z",
    });
    expect(writeSubmission(dir, submission, at)).toBe(
      "a-form-1-20261216T031502123Z.json",
    );
    expect(writeSubmission(dir, submission, at)).toBe(
      "a-form-1-20261216T031502123Z-2.json",
    );
    expect(readdirSync(dir)).toHaveLength(2);
  });
});

describe("start-up (patterns 1.4, U6-REL-3)", () => {
  it("stops with a message naming the port when it is in use", async () => {
    const blocker = createServer();
    await new Promise<void>((r) => blocker.listen(0, "127.0.0.1", r));
    const address = blocker.address();
    const port =
      typeof address === "object" && address !== null ? address.port : 0;
    const run = createRun(join(temp(), "demo-results"));
    await expect(startServer({ run, port })).rejects.toThrow(PortInUseError);
    await expect(startServer({ run, port })).rejects.toThrow(
      `Port ${port} is in use. Stop the other program or pass --port.`,
    );
    await new Promise<void>((r) => blocker.close(() => r()));
  });

  it("reads --new-run and --port, and refuses anything else", () => {
    expect(parseArgs([])).toEqual({ newRun: false, port: 5940 });
    expect(parseArgs(["--new-run", "--port", "6001"])).toEqual({
      newRun: true,
      port: 6001,
    });
    for (const bad of [
      ["--port"],
      ["--port", "0"],
      ["--port", "70000"],
      ["--port", "x"],
      ["--other"],
    ])
      expect(() => parseArgs(bad), bad.join(" ")).toThrow(/Usage/);
  });

  it("exits with 1 and the usage line on bad arguments", async () => {
    expect(await main(["--bogus"])).toBe(1);
  });
});
