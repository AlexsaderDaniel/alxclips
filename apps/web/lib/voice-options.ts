/** Texto em voz: partes puras (seguras para o navegador). O que roda o programa de voz fica em voice.ts (só servidor). */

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
export const SAMPLE_TEXT = "Olá, essa é a minha voz.";

/** Arquivo público da amostra de uma voz (gerado por scripts/make-voice-samples.ts). */
export const sampleUrl = (voiceId: string): string => `/voice-samples/${voiceId.replace(":", "-")}.mp3`;

/** Limite de texto por pedido (rascunho local; a voz premium terá os limites e o preço dela). */
export const MAX_CHARS = 4000;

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
