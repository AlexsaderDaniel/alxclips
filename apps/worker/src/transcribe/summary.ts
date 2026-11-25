export type WhisperSegment = { start: number; end: number; text: string; no_speech: number; logprob: number };
export type TranscriptSummary = { text: string; words: number; speechSec: number; repeated: boolean };

const NO_SPEECH_MAX = 0.6; // acima disso o Whisper acha que o trecho não é fala
const MAX_PHRASE = 8;
const TEXT_MAX = 300;

const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * O Whisper "alucina" em trechos de ruído: repete uma palavra ou uma frase dezenas de vezes. Uma palavra só vale até 3 vezes
 * seguidas (gritaria real: "vai vai vai"); uma frase de 2 a 8 palavras repetida 3 vezes ou mais conta uma vez.
 */
function collapse(tokens: string[]): { out: string[]; repeated: boolean } {
  const out: string[] = [];
  let repeated = false;
  const key = tokens.map(norm);
  let i = 0;
  while (i < tokens.length) {
    let done = false;
    for (let n = 1; n <= MAX_PHRASE && !done; n++) {
      let k = 1;
      while (i + (k + 1) * n <= tokens.length && Array.from({ length: n }, (_, j) => j).every((j) => key[i + j] === key[i + k * n + j])) k++;
      if (k >= (n === 1 ? 4 : 3)) {
        out.push(...tokens.slice(i, i + (n === 1 ? 3 : 1) * n));
        i += k * n;
        repeated = done = true;
      }
    }
    if (!done) out.push(tokens[i++] as string);
  }
  return { out, repeated };
}

/** Resumo do que foi dito num corte: só serve de sinal para a detecção, nunca é mostrado como legenda. */
export function summarize(segments: WhisperSegment[]): TranscriptSummary {
  const spoken = segments.filter((s) => s.no_speech < NO_SPEECH_MAX);
  const speechSec = Math.round(spoken.reduce((a, s) => a + (s.end - s.start), 0) * 10) / 10;
  const tokens = spoken.flatMap((s) => s.text.split(/\s+/)).filter((t) => norm(t));
  const { out, repeated } = collapse(tokens);
  return { text: out.join(" ").slice(0, TEXT_MAX), words: out.length, speechSec, repeated };
}
