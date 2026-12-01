// Trilha eletrônica de 30 s gerada por código (sem direitos de terceiros).
// 120 BPM: 1 tempo = 0,5 s, 1 compasso = 2 s. Introdução 0–8 s, queda em 8 s, pausa 24–26 s, final 26–30 s.
// Uso: node scripts/motion/music.mjs <saida.wav>
import { writeFileSync } from "node:fs";

const SR = 44100, LEN = 30, N = SR * LEN, BEAT = 0.5, BAR = 2;
const L = new Float32Array(N), R = new Float32Array(N);
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 7;
const noise = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 31) - 1;
const add = (i, v, pan = 0) => { if (i >= 0 && i < N) { L[i] += v * (1 - pan); R[i] += v * (1 + pan); } };

// seções
const drop = (t) => (t >= 8 && t < 24) || (t >= 26 && t < 29);
const build = (t) => t >= 4 && t < 8;

// bombeado: o que não é bumbo abaixa a cada tempo (sidechain)
const duck = (t) => (t >= 4 && t < 29 && !(t >= 24 && t < 26) ? 0.35 + 0.65 * Math.min(1, (t % BEAT) / 0.22) : 1);

function kick(t0, amp = 1) {
  let ph = 0;
  for (let i = 0; i < SR * 0.4; i++) {
    const t = i / SR, f = 45 + 110 * Math.exp(-t * 28);
    ph += (2 * Math.PI * f) / SR;
    add(Math.round(t0 * SR) + i, amp * Math.sin(ph) * Math.exp(-t * 7) * 0.9);
  }
}
function hit(t0, dur, decay, amp, hp = 1, pan = 0) {
  let prev = 0;
  for (let i = 0; i < SR * dur; i++) {
    const n = noise(), v = hp ? n - prev : n; prev = n;
    add(Math.round(t0 * SR) + i, v * amp * Math.exp(-(i / SR) * decay), pan);
  }
}
const clap = (t0, amp = 0.32) => { hit(t0, 0.02, 60, amp * 0.7); hit(t0 + 0.012, 0.18, 22, amp); };

// sintetizador: serra com desafinação e passa-baixa de um polo
function synth(t0, dur, midi, amp, { voices = 3, detune = 0.12, cut = 0.25, atk = 0.005, rel = 0.08, pan = 0, pulse = false, sc = true } = {}) {
  const s0 = Math.round(t0 * SR), n = Math.round((dur + rel) * SR);
  const phs = Array.from({ length: voices }, (_, k) => k / voices);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let v = 0;
    for (let k = 0; k < voices; k++) {
      const d = voices > 1 ? (k / (voices - 1) - 0.5) * 2 * detune : 0;
      phs[k] = (phs[k] + hz(midi + d) / SR) % 1;
      v += pulse ? (phs[k] < 0.5 ? 1 : -1) : 2 * phs[k] - 1;
    }
    v /= voices;
    lp += cut * (v - lp);
    const env = Math.min(1, t / atk) * (t < dur ? 1 : Math.exp(-(t - dur) / rel * 4));
    add(s0 + i, lp * env * amp * (sc ? duck(t0 + t) : 1), pan);
  }
}

// Lá menor: Am – F – C – G (um compasso cada)
const CHORDS = [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]];
const BASS = [45, 41, 48, 43];
const LEAD = [
  [76, null, 72, 76, 81, null, 79, 76],
  [77, null, 72, 77, 81, null, 79, 77],
  [79, null, 76, 79, 84, null, 83, 79],
  [86, null, 83, 79, 83, null, 86, null],
];

for (let bar = 0; bar < LEN / BAR; bar++) {
  const b0 = bar * BAR, c = bar % 4;
  for (let s = 0; s < 8; s++) {
    const t = b0 + s * 0.25;
    if (t >= 29) continue;
    const on = s % 2 === 0;
    // bumbo: no build e na queda
    if (on && (build(t) || drop(t))) kick(t);
    // palma no 2 e no 4
    if (drop(t) && (s === 2 || s === 6)) clap(t);
    // chimbal: fechado na introdução, aberto no contratempo na queda
    if (t < 24 || t >= 26) {
      if (!on) hit(t, drop(t) ? 0.14 : 0.04, drop(t) ? 14 : 60, drop(t) ? 0.16 : 0.1, 1, 0.25);
      else if (drop(t)) hit(t, 0.03, 70, 0.07, 1, -0.2);
    }
    // baixo no contratempo
    if (!on && (build(t) || drop(t))) synth(t, 0.2, BASS[c], 0.42, { voices: 2, detune: 0.05, cut: 0.12 });
    // acordes: pads na introdução e na pausa, ataques curtos na queda
    if (drop(t) && !on) for (const m of CHORDS[c]) synth(t, 0.16, m + 12, 0.11, { voices: 3, cut: 0.35, pan: (m % 3 - 1) * 0.3 });
    // melodia: só na queda, com eco
    const note = LEAD[c][s];
    // na introdução a mesma melodia entra abafada, para o gancho aparecer já no começo
    if (t < 8 && note) synth(t, 0.2, note, 0.1 + 0.05 * (t / 8), { voices: 2, detune: 0.08, pulse: true, cut: 0.05 + 0.2 * (t / 8), rel: 0.15, sc: false });
    if (drop(t) && note) {
      synth(t, 0.2, note, 0.13, { voices: 2, detune: 0.08, pulse: true, cut: 0.45, rel: 0.12 });
      synth(t + 0.375, 0.2, note, 0.05, { voices: 1, pulse: true, cut: 0.3, pan: 0.6 });
      synth(t + 0.75, 0.2, note, 0.03, { voices: 1, pulse: true, cut: 0.25, pan: -0.6 });
    }
  }
  if (b0 < 8 || (b0 >= 24 && b0 < 26)) for (const m of CHORDS[c]) synth(b0, BAR - 0.05, m + 12, 0.15, { voices: 4, detune: 0.18, cut: 0.1, atk: 0.3, rel: 0.4, pan: (m % 3 - 1) * 0.4, sc: false });
}

// rufada de caixa e subida de ruído antes de cada queda
for (const [a, z] of [[6, 8], [24, 26]]) {
  for (let t = a; t < z; t += t < z - 1 ? 0.25 : 0.125) hit(t, 0.08, 30, 0.08 + 0.2 * ((t - a) / (z - a)), 1);
  let prev = 0;
  for (let i = 0; i < (z - a) * SR; i++) {
    const p = i / ((z - a) * SR), n = noise();
    add(a * SR + i, (n - prev * (1 - p)) * 0.12 * p * p); prev = n;
  }
}
// pratos na entrada da queda e acorde final
for (const t of [8, 26]) { hit(t, 1.6, 2.5, 0.22, 1); kick(t, 1.1); }
kick(29, 1.2); hit(29, 1.0, 3, 0.2, 1);
for (const m of [45, 57, 60, 64, 69]) synth(29, 0.05, m, 0.12, { voices: 3, cut: 0.2, rel: 0.9, sc: false });

// mestre: saturação suave, normaliza a -1 dB, entrada e saída suaves
let peak = 0;
for (let i = 0; i < N; i++) { L[i] = Math.tanh(L[i] * 1.2); R[i] = Math.tanh(R[i] * 1.2); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
const g = 0.7 / peak, fade = SR * 0.6; // pico a -3 dB: o AAC passa um pouco do pico do WAV
const buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  const f = Math.min(1, i / 400, (N - i) / fade) * g;
  buf.writeInt16LE(Math.round(L[i] * f * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(R[i] * f * 32767), 46 + i * 4);
}
writeFileSync(process.argv[2] ?? "musica.wav", buf);
console.log("música:", process.argv[2] ?? "musica.wav");
