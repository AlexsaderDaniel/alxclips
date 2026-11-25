import { spawn } from "node:child_process";
import { constants, setPriority } from "node:os";
import type { TranscribeFn, TranscribeResult } from "./sweep";

/** Lê o que o tools/whisper/transcribe.py imprime: um JSON por linha (cabeçalho, depois um por arquivo). */
export function parseWhisperOutput(stdout: string): TranscribeResult[] {
  const out: TranscribeResult[] = [];
  for (const raw of stdout.split(/\r?\n/)) {
    const line = raw.replace(/^﻿/, "").trim();
    if (!line.startsWith("{")) continue;
    try {
      const o = JSON.parse(line);
      if (typeof o.file !== "string") continue;
      out.push(o.segments ? { file: o.file, segments: o.segments } : { file: o.file, error: String(o.error ?? "sem resultado") });
    } catch {
      /* linha que não é JSON: ignora */
    }
  }
  return out;
}

export type WhisperOptions = { python: string; script: string; model: string; device?: string; timeoutMs?: number };

/**
 * Roda o transcribe.py com os arquivos (modelo carregado uma vez por lote), em prioridade baixa para o Windows dar preferência
 * ao ffmpeg que grava as lives. Um lote por vez: quem chama garante que não há dois ao mesmo tempo.
 */
export function whisperCli(o: WhisperOptions): TranscribeFn {
  return (files) =>
    new Promise((resolve, reject) => {
      const child = spawn(o.python, [o.script, "--model", o.model, "--device", o.device ?? "cpu", ...files], { windowsHide: true });
      try {
        if (child.pid) setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
      } catch {
        /* sem permissão para mudar a prioridade: segue normal */
      }
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (b) => (stdout += b));
      child.stderr.on("data", (b) => (stderr += b));
      const timer = setTimeout(() => child.kill(), o.timeoutMs ?? 10 * 60_000);
      child.on("error", (err) => (clearTimeout(timer), reject(err)));
      child.on("close", (code) => {
        clearTimeout(timer);
        const results = parseWhisperOutput(stdout);
        if (results.length) return resolve(results);
        reject(new Error(`Whisper saiu com código ${code}: ${stderr.trim().split("\n").slice(-2).join(" | ")}`));
      });
    });
}
