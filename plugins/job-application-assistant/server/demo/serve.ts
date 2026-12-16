// The fixture server (U6 logical component L3; nfr-design-patterns.md sections 1.4 and 4.2;
// BR-SUB-1 to BR-SUB-7, U6-SEC-1 to U6-SEC-3, U6-REL-3, U6-PERF-4).
//
// It serves the files directly in fixtures/forms/ from memory and accepts one write, POST /submit,
// which becomes one new file in the current run's submissions/ folder. A request path is only ever
// looked up in the allowlist, never joined to a folder, so no path trick can reach another file.
// Log lines carry the method, the path and the status, never a submitted value.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join } from "node:path";
import { toTimestamp } from "../src/core/schema.js";
import { isEntry } from "./cli.js";
import { fixturesDir } from "./paths.js";
import { createRun, latestRun, resultsDir, runName, type Run } from "./runs.js";
import {
  CapturedSubmissionSchema,
  SubmissionBodySchema,
  type CapturedSubmission,
} from "./schemas.js";

export const DEFAULT_PORT = 5940;
export const HOST = "127.0.0.1";
export const MAX_BODY_BYTES = 64 * 1024;
const MAX_LOGGED_PATH = 200;

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "Content-Security-Policy":
    "default-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
};

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

type Stored = { bytes: Buffer; type: string };

/** The port is taken by another program (U6-REL-3); the server never moves to another port. */
export class PortInUseError extends Error {
  constructor(port: number) {
    super(`Port ${port} is in use. Stop the other program or pass --port.`);
    this.name = "PortInUseError";
  }
}

/**
 * Every regular, visible `.html`, `.js` or `.css` file directly in `dir`, read once. Folders,
 * links, hidden files and other types are left out, so they answer 404.
 */
export function loadAllowlist(dir: string): Map<string, Stored> {
  const allow = new Map<string, Stored>();
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const type = CONTENT_TYPES[extname(entry.name)];
    if (!entry.isFile() || entry.name.startsWith(".") || type === undefined)
      continue;
    allow.set(`/${entry.name}`, {
      bytes: readFileSync(join(dir, entry.name)),
      type,
    });
  }
  const index = allow.get("/index.html");
  if (index !== undefined) allow.set("/", index);
  return allow;
}

/** `20261216T031502123Z` from a date: sortable, and safe in a file name on every system. */
export function fileStamp(date: Date): string {
  return date.toISOString().replace(/[-:.]/g, "");
}

/**
 * Writes the submission as a new file (`wx`); on a clash in the same millisecond a counter is
 * added to the name. Returns the file name.
 */
export function writeSubmission(
  dir: string,
  submission: CapturedSubmission,
  now: Date,
): string {
  const base = `${submission.applicantId}-${submission.formId}-${fileStamp(now)}`;
  const text = `${JSON.stringify(submission, null, 2)}\n`;
  for (let n = 1; ; n++) {
    const name = n === 1 ? `${base}.json` : `${base}-${n}.json`;
    try {
      writeFileSync(join(dir, name), text, { flag: "wx" });
      return name;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST" || n >= 100)
        throw err;
    }
  }
}

export type ServerOptions = {
  run: Run;
  port?: number;
  formsDir?: string;
  log?: (line: string) => void;
  now?: () => Date;
};

export type RunningServer = {
  server: Server;
  port: number;
  url: string;
  close: () => Promise<void>;
};

class BodyTooLarge extends Error {}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers["content-length"] ?? "0");
    if (declared > MAX_BODY_BYTES) return reject(new BodyTooLarge());
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        req.removeAllListeners("data");
        req.pause();
        reject(new BodyTooLarge());
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function mediaType(req: IncomingMessage): string {
  return (
    (req.headers["content-type"] ?? "").split(";")[0]?.trim().toLowerCase() ??
    ""
  );
}

/** Starts the server on 127.0.0.1. Port 0 lets the system choose a free port (tests). */
export function startServer(options: ServerOptions): Promise<RunningServer> {
  const allow = loadAllowlist(options.formsDir ?? join(fixturesDir(), "forms"));
  const log = options.log ?? ((line: string) => console.log(line));
  const now = options.now ?? (() => new Date());
  const submissions = join(options.run.path, "submissions");

  const handle = async (
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<number> => {
    const send = (
      status: number,
      body: string | Buffer,
      type = "text/plain; charset=utf-8",
      extra: Record<string, string> = {},
    ): number => {
      res.writeHead(status, { "Content-Type": type, ...extra });
      res.end(req.method === "HEAD" ? undefined : body);
      return status;
    };
    const path = (req.url ?? "/").split("?")[0] ?? "/";
    if (req.method === "GET" || req.method === "HEAD") {
      const file = allow.get(path);
      return file === undefined
        ? send(404, "Not found.")
        : send(200, file.bytes, file.type);
    }
    if (req.method !== "POST" || path !== "/submit")
      return send(405, "Method not allowed.", undefined, {
        Allow: "GET, HEAD, POST",
      });

    let body: Buffer;
    try {
      body = await readBody(req);
    } catch (err) {
      if (!(err instanceof BodyTooLarge)) throw err;
      res.on("finish", () => req.socket.destroy());
      return send(413, "The submission is larger than 64 KB.", undefined, {
        Connection: "close",
      });
    }
    if (mediaType(req) !== "application/json")
      return send(415, "Send the submission as application/json.");
    let parsed: unknown;
    try {
      parsed = JSON.parse(body.toString("utf8"));
    } catch {
      return send(400, "The submission is not valid JSON.");
    }
    const checked = SubmissionBodySchema.safeParse(parsed);
    if (!checked.success)
      return send(400, "The submission does not match the expected shape.");
    const at = now();
    const submission = CapturedSubmissionSchema.parse({
      ...checked.data,
      run: options.run.number,
      submittedAt: toTimestamp(at),
    });
    try {
      writeSubmission(submissions, submission, at);
    } catch {
      return send(500, "The submission could not be saved. Submit again.");
    }
    return send(201, "Received.");
  };

  const server = createServer((req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS))
      res.setHeader(name, value);
    const path = ((req.url ?? "/").split("?")[0] ?? "/").slice(
      0,
      MAX_LOGGED_PATH,
    );
    handle(req, res).then(
      (status) => log(`${req.method ?? "?"} ${path} ${status}`),
      () => {
        if (!res.headersSent) {
          res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Something went wrong.");
        } else res.end();
        log(`${req.method ?? "?"} ${path} 500`);
      },
    );
  });
  server.requestTimeout = 10_000;
  server.headersTimeout = 5_000;

  const port = options.port ?? DEFAULT_PORT;
  return new Promise((resolve, reject) => {
    server.once("error", (err: NodeJS.ErrnoException) => {
      reject(err.code === "EADDRINUSE" ? new PortInUseError(port) : err);
    });
    server.listen(port, HOST, () => {
      const bound = (server.address() as AddressInfo).port;
      resolve({
        server,
        port: bound,
        url: `http://${HOST}:${bound}/`,
        close: () =>
          new Promise<void>((done, fail) => {
            server.closeAllConnections();
            server.close((err) => (err ? fail(err) : done()));
          }),
      });
    });
  });
}

export type ServeArgs = { newRun: boolean; port: number };

/** `[--new-run] [--port N]`; anything else is refused with the usage line. */
export function parseArgs(argv: readonly string[]): ServeArgs {
  const usage = "Usage: npm run demo:serve -- [--new-run] [--port N]";
  let newRun = false;
  let port = DEFAULT_PORT;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--new-run") newRun = true;
    else if (arg === "--port") {
      const value = argv[++i] ?? "";
      if (
        !/^\d{1,5}$/.test(value) ||
        Number(value) < 1 ||
        Number(value) > 65535
      )
        throw new Error(`--port needs a number from 1 to 65535. ${usage}`);
      port = Number(value);
    } else throw new Error(usage);
  }
  return { newRun, port };
}

export async function main(argv: readonly string[]): Promise<number> {
  try {
    const args = parseArgs(argv);
    const run = args.newRun ? createRun(resultsDir()) : latestRun(resultsDir());
    const running = await startServer({ run, port: args.port });
    console.log(`Recording ${runName(run.number)} at ${running.url}`);
    return 0;
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}

if (isEntry("serve")) {
  const code = await main(process.argv.slice(2));
  if (code !== 0) process.exit(code);
}
