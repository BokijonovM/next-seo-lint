import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { connect, createServer } from "node:net";

const READY_TIMEOUT = 60_000;
// Next.js uses this name in middleware, where a rewrite to "localhost" from a server on 127.0.0.1
// counts as another site. "localhost" also keeps the server off the network.
const HOST = "localhost";

export interface RunningServer {
  origin: string;
  /** The last error lines that the server printed. */
  errors: () => string;
  stop: () => Promise<void>;
}

export class ServerError extends Error {}

/** Starts `next start` on a free port. The process is stopped even if this one ends unexpectedly. */
export async function startServer(dir: string, nextBin: string): Promise<RunningServer> {
  const port = await freePort();
  const origin = `http://${HOST}:${port}`;
  const env = { ...process.env, NODE_ENV: "production" as const, NEXT_TELEMETRY_DISABLED: "1" };
  delete (env as NodeJS.ProcessEnv)["PORT"];

  const child = spawn(process.execPath, [nextBin, "start", "-p", String(port), "-H", HOST], {
    cwd: dir,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    // Older Next.js versions start workers, so the whole group has to be stopped together.
    detached: process.platform !== "win32",
  });

  let output = "";
  const collect = (chunk: Buffer) => {
    output = (output + chunk.toString()).slice(-4000);
  };
  child.stdout.on("data", collect);
  child.stderr.on("data", collect);

  let exited = false;
  const exit = new Promise<void>((resolve) => {
    const done = () => {
      exited = true;
      resolve();
    };
    child.once("exit", done);
    child.once("error", (error) => {
      output += error.message;
      done();
    });
  });

  const killNow = () => {
    if (!exited) kill(child, "SIGKILL");
  };
  process.once("exit", killNow);

  const stop = async () => {
    if (!exited) {
      kill(child, "SIGTERM");
      const timer = setTimeout(killNow, 3000);
      await exit;
      clearTimeout(timer);
    }
    // The main process can end before its workers do.
    if (process.platform !== "win32") kill(child, "SIGKILL");
    process.removeListener("exit", killNow);
  };

  const deadline = Date.now() + READY_TIMEOUT;
  while (!exited && Date.now() < deadline) {
    if (await responds(port)) return { origin, errors: () => lastLines(output), stop };
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const reason = exited ? lastLines(output) : "it did not answer within 60 seconds";
  await stop();
  throw new ServerError(reason || "it ended without a message");
}

function kill(child: ChildProcess, signal: "SIGTERM" | "SIGKILL"): void {
  if (child.pid === undefined) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
    return;
  }
  try {
    process.kill(-child.pid, signal);
  } catch {
    // The group has already ended.
  }
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, HOST, () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function responds(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect(port, HOST);
    const end = (result: boolean) => {
      socket.destroy();
      resolve(result);
    };
    socket.once("connect", () => end(true));
    socket.once("error", () => end(false));
  });
}

function lastLines(output: string): string {
  const lines = output
    // eslint-disable-next-line no-control-regex
    .replace(/\u001B\[[0-9;]*m/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !/^(at |▲|- (Local|Network)|✓|Node\.js v)/.test(line));
  return lines.slice(0, 4).join(" ").slice(0, 400);
}
