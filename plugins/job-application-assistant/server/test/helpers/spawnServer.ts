// Child-process harness (nfr-design-patterns.md section 6): starts the built bundle with a chosen
// JOBAPP_DB and speaks newline-delimited JSON-RPC over standard input and output itself, so tests
// see every raw standard-output line (U1-REL-4). Serves the standard-output, two-process
// (U1-TEST-5) and performance (U1-TEST-6) tests.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const BUNDLE = fileURLToPath(
  new URL("../../dist/index.js", import.meta.url),
);

export type Exit = { code: number | null; signal: NodeJS.Signals | null };
export type LogLine = Record<string, unknown> & { event: string };
export type RpcMessage = {
  jsonrpc: "2.0";
  id?: number;
  result?: unknown;
  error?: { code: number; message: string };
};
export type ToolResult = {
  ok: boolean;
  code?: string;
  message?: string;
  data?: unknown;
};

export type Server = {
  child: ChildProcess;
  pid: number;
  /** Every standard-output line, raw. */
  stdoutLines: string[];
  /** Every standard-error line, raw. */
  stderrLines: string[];
  /** Standard-error lines that are log lines, parsed. */
  logLines: () => LogLine[];
  exited: Promise<Exit>;
  request: (method: string, params?: unknown) => Promise<RpcMessage>;
  notify: (method: string, params?: unknown) => void;
  /** Sends initialize and the initialized notification; returns the initialize answer. */
  initialize: () => Promise<RpcMessage>;
  callTool: (name: string, args: unknown) => Promise<ToolResult>;
  closeStdin: () => void;
};

export function startServer(
  dbPath: string | undefined,
  extraEnv: NodeJS.ProcessEnv = {},
): Server {
  if (!existsSync(BUNDLE)) {
    throw new Error(`${BUNDLE} is missing: run npm run build first.`);
  }
  const env: NodeJS.ProcessEnv = { ...process.env, ...extraEnv };
  delete env.JOBAPP_DB;
  if (dbPath !== undefined) env.JOBAPP_DB = dbPath;
  const child = spawn(process.execPath, [BUNDLE], {
    env,
    stdio: ["pipe", "pipe", "pipe"],
  });
  const stdoutLines: string[] = [];
  const stderrLines: string[] = [];
  const pending = new Map<number, (m: RpcMessage) => void>();
  let nextId = 1;

  const splitter = (into: string[], onLine?: (line: string) => void) => {
    let rest = "";
    return (chunk: Buffer) => {
      rest += chunk.toString("utf8");
      let i: number;
      while ((i = rest.indexOf("\n")) >= 0) {
        const line = rest.slice(0, i);
        rest = rest.slice(i + 1);
        into.push(line);
        onLine?.(line);
      }
    };
  };
  child.stdout.on(
    "data",
    splitter(stdoutLines, (line) => {
      let msg: RpcMessage;
      try {
        msg = JSON.parse(line) as RpcMessage;
      } catch {
        return; // The standard-output test reports lines that are not JSON.
      }
      if (typeof msg.id === "number") pending.get(msg.id)?.(msg);
    }),
  );
  child.stderr.on("data", splitter(stderrLines));
  child.stdin.on("error", () => {}); // Writing after the server exited is not a test failure.

  const exited = new Promise<Exit>((resolve) => {
    child.on("exit", (code, signal) => {
      for (const [, reject] of pending) {
        reject({
          jsonrpc: "2.0",
          error: { code: -1, message: "server exited" },
        });
      }
      pending.clear();
      resolve({ code, signal });
    });
  });

  const write = (msg: unknown) => {
    if (child.stdin.writable) child.stdin.write(`${JSON.stringify(msg)}\n`);
  };
  const request = (method: string, params?: unknown) =>
    new Promise<RpcMessage>((resolve) => {
      const id = nextId++;
      pending.set(id, (m) => {
        pending.delete(id);
        resolve(m);
      });
      write({ jsonrpc: "2.0", id, method, params });
    });
  const notify = (method: string, params?: unknown) =>
    write({ jsonrpc: "2.0", method, params });

  return {
    child,
    pid: child.pid ?? 0,
    stdoutLines,
    stderrLines,
    logLines: () =>
      stderrLines
        .filter((l) => l.startsWith("{"))
        .map((l) => JSON.parse(l) as LogLine),
    exited,
    request,
    notify,
    initialize: async () => {
      const answer = await request("initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "jobapp-tests", version: "0" },
      });
      notify("notifications/initialized");
      return answer;
    },
    callTool: async (name, args) => {
      const answer = await request("tools/call", { name, arguments: args });
      if (answer.error !== undefined) {
        return {
          ok: false,
          code: "TRANSPORT",
          message: answer.error.message,
        };
      }
      return (answer.result as { structuredContent: ToolResult })
        .structuredContent;
    },
    closeStdin: () => child.stdin.end(),
  };
}

/** Resolves with the exit, or rejects when the server is still running after `ms`. */
export function exitWithin(server: Server, ms: number): Promise<Exit> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      server.child.kill("SIGKILL");
      reject(new Error(`server still running after ${ms} ms`));
    }, ms);
    void server.exited.then((exit) => {
      clearTimeout(timer);
      resolve(exit);
    });
  });
}

/** Kills the server if a test left it running. */
export async function stopServer(server: Server): Promise<void> {
  if (server.child.exitCode === null && server.child.signalCode === null) {
    server.child.kill("SIGKILL");
    await server.exited;
  }
}
