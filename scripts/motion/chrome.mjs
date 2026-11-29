// Chrome sem janela controlado pelo protocolo de depuração (sem dependências).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome"].find(existsSync);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function openChrome({ width, height, scale = 1, port = 9333 }) {
  if (!CHROME) throw new Error("Chrome não encontrado");
  const profile = mkdtempSync(join(tmpdir(), "alx-motion-"));
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--allow-file-access-from-files", "--hide-scrollbars", "--use-angle=d3d11", "--enable-gpu", "--force-color-profile=srgb", `--window-size=${width},${height}`, "about:blank"], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === "page"); } catch {}
  }
  if (!target) { chrome.kill(); throw new Error("Chrome não respondeu"); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const waiting = new Map();
  const errors = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  };
  const cdp = (method, params = {}) => new Promise((res, rej) => { const n = ++id; waiting.set(n, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result))); ws.send(JSON.stringify({ id: n, method, params })); });
  const js = async (expression) => { const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "erro na página"); return r.result.value; };
  await cdp("Runtime.enable");
  await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
  const open = async (url) => {
    await cdp("Page.navigate", { url });
    await sleep(100);
    for (let i = 0; i < 300 && (await js("document.readyState").catch(() => "")) !== "complete"; i++) await sleep(100);
  };
  const shot = async (format = "png", quality) => Buffer.from((await cdp("Page.captureScreenshot", { format, quality })).data, "base64");
  const close = async () => {
    ws.close(); chrome.kill();
    await sleep(300);
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  };
  return { cdp, js, open, shot, close, errors };
}
