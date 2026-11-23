import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { ChildHandle } from "./supervisor";

/** Sobe o processo filho de um monitor (um processo por monitor: se um cai, os outros seguem). */
export function spawnChild(
  monitorId: string,
  o: { entry?: string; execArgv?: string[]; env?: NodeJS.ProcessEnv } = {},
): ChildHandle {
  const entry = o.entry ?? fileURLToPath(new URL("./runner.ts", import.meta.url));
  const proc = fork(entry, [monitorId], {
    execArgv: o.execArgv ?? ["--import", "tsx"],
    env: { ...process.env, ...o.env },
    stdio: ["ignore", "inherit", "inherit", "ipc"],
  });
  const listeners: ((code: number | null) => void)[] = [];
  let exited = false;
  proc.on("exit", (code) => {
    exited = true;
    for (const cb of listeners) cb(code);
  });
  proc.on("error", () => {
    if (!exited) {
      exited = true;
      for (const cb of listeners) cb(1);
    }
  });
  return {
    kill() {
      if (exited) return;
      proc.kill("SIGTERM");
      setTimeout(() => {
        if (!exited) proc.kill("SIGKILL");
      }, 5000).unref();
    },
    onExit(cb) {
      listeners.push(cb);
    },
  };
}