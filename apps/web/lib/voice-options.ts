/** Texto em voz: partes puras (seguras para o navegador). O que roda o programa de voz fica em voice.ts (só servidor). */
import { creditsFor } from "@alx/credits";

export type VoiceOption = { id: string; label: string; hint: string };

/**
 * Vozes locais de rascunho, em português do Brasil. Masculinas: Piper (`id` = nome do modelo em tools/tts/models).
 * Femininas: Kokoro (`id` = "kokoro:<nome>", receitas em tools/tts/sintetizar.py), porque o Piper não tem voz feminina em pt-BR.
 */
export const VOICES: VoiceOption[] = [
  { id: "kokoro:dora", label: "Dora", hint: "feminina" },
  { id: "kokoro:bia", label: "Bia", hint: "feminina" },
  { id: "pt_BR-faber-medium", label: "Faber", hint: "masculina" },
  { id: "pt_BR-cadu-medium", label: "Cadu", hint: "masculina" },
  { id: "pt_BR-jeff-medium", label: "Jeff", hint: "masculina" },
];

/** Frase das amostras: a pessoa ouve cada voz antes de gerar o roteiro (de graça, sem gastar créditos). */
export const SAMPLE_TEXT = "Olá, essa é a minha voz. Hoje de noite tem live, gente!";

/** Arquivo público da amostra de uma voz (gerado por scripts/make-voice-samples.ts). */
export const sampleUrl = (voiceId: string): string => `/voice-samples/${voiceId.replace(":", "-")}.mp3`;

/** Limite de um pedido ao servidor: a geração precisa caber na espera do navegador (5 min; a voz feminina é a lenta). */
export const MAX_CHARS = 4000;
/** Limite do roteiro na página: o que passa de MAX_CHARS vai em partes e vira um áudio só. */
export const MAX_SCRIPT_CHARS = 10_000;

/** Corta o roteiro em partes de até `max` letras: no fim de uma frase; sem frase por perto, num espaço; sem espaço, no limite. */
export function splitScript(text: string, max: number = MAX_CHARS): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const ends = [...rest.slice(0, max + 1).matchAll(/[.!?…]+["')\]]*(?=\s)|(?=\n)/g)].map((m) => m.index + m[0].length).filter((i) => i >= max / 2 && i <= max);
    const space = rest.lastIndexOf(" ", max);
    const cut = ends.at(-1) ?? (space > 0 ? space : max);
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  return rest ? [...parts, rest] : parts;
}

/** Créditos do roteiro inteiro: cada parte é cobrada como um pedido. */
export const scriptCredits = (text: string): number => splitScript(text).reduce((n, p) => n + creditsFor("tts", { chars: p.length }), 0);

/** Antes de gerar: quanto custa, com quanto a pessoa fica e quanto falta. */
export function voiceCost(text: string, balance: number): { cost: number; after: number; missing: number } {
  const cost = scriptCredits(text);
  return { cost, after: Math.max(0, balance - cost), missing: Math.max(0, cost - balance) };
}

/** Junta WAVs do mesmo formato num só (as partes de um roteiro longo). Roda no navegador. */
export function joinWavs(parts: Uint8Array[]): Uint8Array {
  const read = (w: Uint8Array) => {
    const v = new DataView(w.buffer, w.byteOffset, w.byteLength);
    let fmt: Uint8Array | null = null;
    for (let p = 12; p + 8 <= w.length; ) {
      const id = String.fromCharCode(...w.subarray(p, p + 4));
      const size = v.getUint32(p + 4, true);
      if (id === "fmt ") fmt = w.subarray(p + 8, p + 24);
      if (id === "data" && fmt) return { fmt, data: w.subarray(p + 8, p + 8 + Math.min(size, w.length - p - 8)) };
      p += 8 + size + (size % 2);
    }
    throw new Error("Áudio inválido.");
  };
  const all = parts.map(read);
  if (all.some((a) => String(a.fmt) !== String(all[0]!.fmt))) throw new Error("As partes têm formatos diferentes.");
  const size = all.reduce((n, a) => n + a.data.length, 0);
  const out = new Uint8Array(44 + size);
  const v = new DataView(out.buffer);
  const tag = (at: number, s: string) => out.set([...s].map((c) => c.charCodeAt(0)), at);
  tag(0, "RIFF");
  v.setUint32(4, 36 + size, true);
  tag(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  out.set(all[0]!.fmt, 20);
  tag(36, "data");
  v.setUint32(40, size, true);
  let at = 44;
  for (const a of all) {
    out.set(a.data, at);
    at += a.data.length;
  }
  return out;
}

// Medido na VPS em 30/11/2026: ~18 letras por segundo de áudio; a feminina (Kokoro) demora muito mais para gerar.
export const audioSeconds = (chars: number): number => (chars > 0 ? Math.max(1, Math.round(chars / 18)) : 0);
export const waitSeconds = (chars: number, voiceId: string): number => Math.ceil(voiceId.startsWith("kokoro:") ? 2 + chars * 0.027 : 1 + chars * 0.0032);
/** "9 s", "1 min", "3 min 42 s". */
export const clock = (s: number): string => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`);

/** Texto limpo (sem espaços nas pontas nem caracteres de controle) ou null se vazio, longo demais ou não for texto. */
export function cleanText(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  return t.length >= 1 && t.length <= MAX_CHARS ? t : null;
}

/** Duração em milissegundos de um WAV, lida do cabeçalho; 0 se não for um WAV válido. */
export function wavDurationMs(wav: Uint8Array): number {
  const b = Buffer.from(wav.buffer, wav.byteOffset, wav.byteLength);
  if (b.length < 44 || b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WAVE") return 0;
  let byteRate = 0;
  for (let p = 12; p + 8 <= b.length; ) {
    const id = b.toString("latin1", p, p + 4);
    const size = b.readUInt32LE(p + 4);
    if (id === "fmt ") byteRate = b.readUInt32LE(p + 16);
    if (id === "data") return byteRate > 0 ? Math.round((Math.min(size, b.length - p - 8) / byteRate) * 1000) : 0;
    p += 8 + size + (size % 2);
  }
  return 0;
}
