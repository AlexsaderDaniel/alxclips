// Trilha original de 30 s para o vídeo de lançamento, sintetizada por código (sem direitos de terceiros).
// 120 BPM, Ré maior. Intro elegante (0-4), marca (4-8), pulso (8-13), groove (13-20), respiro (20-23),
// subida (23-25), clímax e fecho (25-30). Efeitos discretos nos instantes de cues.js.
// Uso: node scripts/motion/trilha.mjs <saida.wav>
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import "./cues.js";

const C = globalThis.CUES;
const SR = 48000, LEN = 30, N = SR * LEN, BEAT = 0.5;
const bus = () => [new Float32Array(N), new Float32Array(N)];
const music = bus(), drums = bus(), fx = bus(), verb = bus(), echo = bus();
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
let seed = 11;
const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 31) - 1;

/** Escreve uma amostra num barramento, com panorama e envio para reverb e eco. */
function put(b, i, v, pan = 0, rv = 0, dl = 0) {
  if (i < 0 || i >= N) return;
  const l = v * Math.min(1, 1 - pan), r = v * Math.min(1, 1 + pan);
  b[0][i] += l; b[1][i] += r;
  if (rv) { verb[0][i] += l * rv; verb[1][i] += r * rv; }
  if (dl) { echo[0][i] += l * dl; echo[1][i] += r * dl; }
}

/** Filtro de estado variável (estável mesmo com o corte mudando a cada amostra). */
function svf() {
  let a = 0, b = 0;
  return (x, cut, q = 0.7) => {
    const g = Math.tan((Math.PI * clamp(cut, 20, SR * 0.45)) / SR), k = 1 / q;
    const a1 = 1 / (1 + g * (g + k)), v3 = x - b, v1 = a1 * a + g * a1 * v3, v2 = b + g * v1;
    a = 2 * v1 - a; b = 2 * v2 - b;
    return { lp: v2, bp: v1 * k, hp: x - k * v1 - v2 };
  };
}

// dente de serra sem serrilhado (polyBLEP)
const blep = (p, dt) => (p < dt ? ((p /= dt), p + p - p * p - 1) : p > 1 - dt ? ((p = (p - 1) / dt), p * p + p + p + 1) : 0);

/** Pad: várias serras desafinadas, abrindo e fechando o filtro. */
function pad(t0, dur, notes, amp, cut0, cut1, atk = 0.5, rel = 0.9) {
  for (const [n, midi] of notes.entries()) {
    for (const side of [-1, 1]) {
      const phs = [0.13, 0.47, 0.81].map((p) => (p + n * 0.29 + side * 0.17 + 1) % 1);
      const f = svf(), total = Math.round((dur + rel) * SR), s0 = Math.round(t0 * SR);
      for (let i = 0; i < total; i++) {
        const t = i / SR;
        let v = 0;
        for (let k = 0; k < 3; k++) {
          const dt = hz(midi + (k - 1) * 0.09 + side * 0.04) / SR;
          phs[k] = (phs[k] + dt) % 1;
          v += 2 * phs[k] - 1 - blep(phs[k], dt);
        }
        const env = Math.min(1, t / atk) * (t < dur ? 1 : Math.max(0, 1 - (t - dur) / rel) ** 2);
        const cut = cut0 + (cut1 - cut0) * clamp(t / dur);
        put(music, s0 + i, f(v / 3, cut, 0.6).lp * env * amp, side * 0.65, 0.35);
      }
    }
  }
}

/** Nota curta e brilhante (arpejo / melodia). */
function pluck(t0, midi, amp, { pan = 0, cut = 3200, decay = 9, dl = 0.35, rv = 0.3, b = music } = {}) {
  const f = svf(), s0 = Math.round(t0 * SR), dt = hz(midi) / SR;
  let p = 0, p2 = 0.3;
  for (let i = 0; i < SR * 0.6; i++) {
    const t = i / SR;
    p = (p + dt) % 1; p2 = (p2 + dt * 1.004) % 1;
    const saw = 2 * p - 1 - blep(p, dt), tri = 1 - 4 * Math.abs(p2 - 0.5);
    const env = Math.min(1, t / 0.004) * Math.exp(-t * decay);
    put(b, s0 + i, f(saw * 0.55 + tri * 0.6, 280 + cut * Math.exp(-t * 11), 0.9).lp * env * amp, pan, rv, dl);
  }
}

/** Sino FM: a assinatura sonora da marca. */
function bell(t0, midi, amp, pan = 0, len = 2.4, b = music) {
  const s0 = Math.round(t0 * SR), f = hz(midi);
  for (let i = 0; i < SR * len; i++) {
    const t = i / SR, m = Math.sin(2 * Math.PI * f * 3.5 * t) * 1.6 * Math.exp(-t * 5);
    const v = Math.sin(2 * Math.PI * f * t + m) * Math.exp(-t * 2.6) + 0.35 * Math.sin(2 * Math.PI * f * 2.001 * t) * Math.exp(-t * 4);
    put(b, s0 + i, v * amp * Math.min(1, t / 0.003) * Math.min(1, (len - t) / 0.2), pan, 0.55, 0.15);
  }
}
const logoSonoro = (t, amp) => [[0, 74, -0.35], [0.125, 81, 0], [0.25, 78, 0.35]].forEach(([d, m, p]) => bell(t + d, m, amp, p));

function bass(t0, dur, midi, amp, cut = 320) {
  const f = svf(), s0 = Math.round(t0 * SR), dt = hz(midi) / SR;
  let p = 0;
  for (let i = 0; i < (dur + 0.08) * SR; i++) {
    const t = i / SR;
    p = (p + dt) % 1;
    const env = Math.min(1, t / 0.008) * (t < dur ? 1 : Math.max(0, 1 - (t - dur) / 0.08));
    const v = Math.sin(2 * Math.PI * p) * 0.9 + f(2 * p - 1 - blep(p, dt), cut + 700 * Math.exp(-t * 14), 1.1).lp * 0.45;
    put(music, s0 + i, Math.tanh(v * 1.3) * env * amp);
  }
}

const kicks = [];
function kick(t0, amp = 1) {
  kicks.push(t0);
  let ph = 0;
  for (let i = 0; i < SR * 0.45; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * (46 + 120 * Math.exp(-t * 38))) / SR;
    put(drums, Math.round(t0 * SR) + i, (Math.sin(ph) * Math.exp(-t * 8.5) + noise() * 0.12 * Math.exp(-t * 400)) * amp * Math.min(1, t / 0.0015));
  }
}
function noiseHit(t0, { dur, decay, amp, type = "hp", cut, q = 0.7, pan = 0, rv = 0, b = drums }) {
  const f = svf();
  for (let i = 0; i < SR * dur; i++) {
    const t = i / SR;
    put(b, Math.round(t0 * SR) + i, f(noise(), cut, q)[type] * Math.exp(-t * decay) * amp * Math.min(1, t / 0.001), pan, rv);
  }
}
const clap = (t, amp = 0.34) => { for (const [d, a] of [[0, 0.6], [0.011, 0.75], [0.023, 1]]) noiseHit(t + d, { dur: d === 0.023 ? 0.22 : 0.012, decay: 20, amp: amp * a, type: "bp", cut: 1700, q: 1.1, rv: 0.35 }); };
const hat = (t, amp, open = false, pan = 0.22) => noiseHit(t, { dur: open ? 0.2 : 0.06, decay: open ? 18 : 70, amp, cut: 8500, pan });

/** Grave profundo + ar: a batida das revelações. */
function impact(t0, amp = 1) {
  let ph = 0;
  for (let i = 0; i < SR * 2.2; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * (36 + 55 * Math.exp(-t * 9))) / SR;
    put(fx, Math.round(t0 * SR) + i, Math.sin(ph) * Math.exp(-t * 2.4) * amp * 0.75 * Math.min(1, t / 0.004), 0, 0.12);
  }
  noiseHit(t0, { dur: 0.5, decay: 9, amp: amp * 0.35, type: "lp", cut: 2400, rv: 0.8, b: fx });
}
function cymbal(t0, amp, len = 2.2) {
  for (const side of [-1, 1]) noiseHit(t0, { dur: len, decay: 2.2, amp, cut: 6000, pan: side * 0.8, rv: 0.3 });
}
/** Passagem de ar: ruído filtrado que cruza o estéreo, com o pico em `at`. */
function whoosh(at, amp = 0.16, len = 0.6, dir = 1) {
  const f = svf(), s0 = Math.round((at - len * 0.65) * SR);
  for (let i = 0; i < len * SR; i++) {
    const p = i / (len * SR);
    const env = p < 0.65 ? (p / 0.65) ** 2.4 : (1 - (p - 0.65) / 0.35) ** 2;
    put(fx, s0 + i, f(noise(), 350 + 4200 * env, 1.4).bp * env * amp, dir * (p - 0.5) * 1.5, 0.25);
  }
}
function riser(t0, t1, amp) {
  const f = svf(), s0 = Math.round(t0 * SR), len = (t1 - t0) * SR;
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const p = i / len;
    ph += (2 * Math.PI * (220 * 2 ** (p * p * 2.2))) / SR;
    const v = f(noise(), 300 + 7000 * p * p, 1.2).bp * 0.9 + Math.sin(ph) * 0.16;
    put(fx, s0 + i, v * p ** 2.6 * amp * Math.min(1, (len - i) / 400), Math.sin(p * 17) * 0.3 * p, 0.3);
  }
}
/** Toque digital curtinho. */
function blip(t0, midi, amp = 0.05, pan = 0) {
  const s0 = Math.round(t0 * SR), f = hz(midi);
  for (let i = 0; i < SR * 0.14; i++) {
    const t = i / SR;
    put(fx, s0 + i, Math.sin(2 * Math.PI * f * t * (1 + 0.5 * Math.exp(-t * 90))) * Math.exp(-t * 38) * amp * Math.min(1, t / 0.002), pan, 0.35, 0.3);
  }
}

// ---------- arranjo ----------
const CH = {
  Bm9: [59, 62, 66, 69, 73], Gmaj9: [55, 59, 62, 66, 69], Dmaj9: [62, 66, 69, 73, 76], A: [57, 61, 64, 69], Bm7: [59, 62, 66, 69],
  G: [55, 59, 62, 67], Gmaj7: [55, 59, 62, 66], D: [62, 66, 69, 74], Em9: [52, 59, 62, 66, 67], Asus: [57, 62, 64, 69],
};
// [início, fim, acorde, fundamental do baixo]
const SONG = [
  [0, 2, "Bm9", 35], [2, 4, "Gmaj9", 31],
  [4, 6, "Dmaj9", 38], [6, 8, "A", 33],
  [8, 10, "Bm7", 35], [10, 11.5, "Gmaj7", 31], [11.5, 13, "A", 33],
  [13, 15, "D", 38], [15, 17, "A", 33], [17, 18.5, "Bm7", 35], [18.5, 20, "G", 31],
  [20, 21.75, "Gmaj9", 31], [21.75, 23, "Em9", 28], [23, 24, "Asus", 33], [24, 25, "A", 33],
  [25, 26.5, "Dmaj9", 38], [26.5, 27.5, "Gmaj9", 31], [27.5, 28.5, "A", 33], [28.5, 29.2, "Dmaj9", 38],
];
for (const [a, z, name] of SONG) {
  const notes = CH[name];
  const [amp, c0, c1, atk, rel] =
    a < 4 ? [0.085, 260 + a * 180, 620 + a * 200, 1.1, 1] :
    a < 8 ? [0.1, 1300, 2300, a === 4 ? 0.02 : 0.3, 0.9] :
    a < 13 ? [0.07, 900, 1700, 0.15, 0.5] :
    a < 20 ? [0.065, 1500, 2300, 0.05, 0.35] :
    a < 23 ? [0.09, 800, 1500, 0.35, 0.8] :
    a < 25 ? [0.08, 900 + (a - 23) * 1200, 2300 + (a - 23) * 2200, 0.15, 0.2] :
    a < 28.5 ? [0.115, 2600, 3200, 0.02, 0.5] : [0.13, 3000, 900, 0.01, 0.8];
  pad(a, z - a, notes, amp, c0, c1, atk, rel);
}
// subgrave contínuo na abertura
for (const [a, z, , root] of SONG.filter(([a]) => a < 8 || (a >= 20 && a < 23))) bass(a, z - a - 0.08, root, a < 4 ? 0.1 : 0.14, 140);

// arpejo: esparso na abertura, em colcheias na marca, em semicolcheias no groove
const arp = (a, z, step, amp, cut, oct = 12) => {
  for (let t = a, i = 0; t < z - 1e-6; t += step, i++) {
    const seg = SONG.find(([s, e]) => t >= s - 1e-6 && t < e - 1e-6);
    if (!seg) continue;
    const n = CH[seg[2]], note = n[[0, 2, 1, 3, 2, 4, 3, 1][i % 8] % n.length] + oct;
    pluck(t, note, amp * (i % 4 === 0 ? 1.25 : 1), { pan: Math.sin(i * 1.9) * 0.55, cut });
  }
};
arp(1, 4, 0.5, 0.045, 1400);
arp(4.5, 8, 0.25, 0.05, 2400);
arp(9, 13, 0.25, 0.045, 2000);
arp(13, 20, 0.125, 0.034, 3000);
arp(20.5, 23, 0.5, 0.05, 2000);
arp(23, 24.75, 0.125, 0.04, 4200);
arp(25.5, 28.5, 0.25, 0.04, 3800, 24);

// melodia principal: no groove e no clímax
const LEAD = [
  [13, 78], [13.75, 81], [14.5, 78], [15, 76], [15.75, 81], [16.25, 83], [16.5, 81], [17, 78], [17.75, 74], [18.25, 76], [18.5, 79], [19.25, 81], [19.5, 83],
  [25.5, 86], [26, 85], [26.5, 83], [27, 81], [27.5, 85], [28, 88], [28.5, 86],
];
for (const [t, m] of LEAD) {
  pluck(t, m, t >= 25 ? 0.14 : 0.1, { cut: 5200, decay: 5, dl: 0.45 });
  if (t >= 25) bell(t, m, 0.045, 0, 1.4);
}

// ritmo
for (let t = 8; t < 20; t += BEAT) {
  const groove = t >= 13;
  if (t >= 9) kick(t, groove ? 0.62 : 0.45);
  else if (t % 1 === 0) kick(t, 0.38);
  if (t >= 9.5 && (t / BEAT) % 2 === 1) clap(t, groove ? 0.26 : 0.17);
  hat(t + 0.25, groove ? 0.12 : 0.08, groove && t % 2 === 1.5);
  if (groove) { hat(t + 0.125, 0.035, false, -0.35); hat(t + 0.375, 0.05, false, -0.2); }
}
for (const [a, z, , root] of SONG.filter(([a]) => a >= 9 - 1 && a < 20))
  for (let t = a; t < z - 1e-6; t += BEAT) {
    if (a >= 13) { bass(t + 0.25, 0.18, root, 0.26, 420); bass(t + 0.375, 0.09, root + 12, 0.11, 600); }
    else bass(t + 0.25, 0.2, root, 0.2, 260);
  }
// respiro: pulso a meio tempo
for (const t of [20, 21, 21.75, 22, 22.5]) kick(t, t === 21.75 ? 0.7 : 0.4);
for (const t of [21.5, 22.5]) clap(t, 0.15);
// subida
for (let t = 23; t < 24.75; t += t < 24 ? 0.25 : 0.125) {
  const p = (t - 23) / 1.75;
  noiseHit(t, { dur: 0.09, decay: 34, amp: 0.05 + 0.2 * p, type: "bp", cut: 1500 + 2500 * p, q: 1, rv: 0.2 });
  if (t % 0.5 === 0) kick(t, 0.35 + 0.2 * p);
}
riser(22.5, 24.92, 0.3);
// clímax
for (let t = 25; t < 28.5; t += BEAT) {
  kick(t, t === 25 ? 0.9 : 0.58);
  if ((t / BEAT) % 2 === 1) clap(t, 0.24);
  hat(t + 0.25, 0.1, t % 1 === 0.5);
}
for (const [a, z, , root] of SONG.filter(([a]) => a >= 25 && a < 28.5)) bass(a, z - a - 0.05, root, 0.3, 380);
kick(28.5, 0.95); bass(28.5, 0.9, 38, 0.3, 240);

// revelações
riser(2.4, C.marca - 0.04, 0.17);
riser(7.2, C.mascote - 0.02, 0.07);
riser(12.1, C.telas[0] - 0.02, 0.09);
impact(C.marca, 0.8); logoSonoro(C.marca, 0.1); cymbal(C.marca, 0.05);
impact(C.luzes, 0.42); cymbal(C.luzes, 0.035, 1.4);
impact(C.salto, 0.3);
impact(C.telas[0], 0.45); cymbal(C.telas[0], 0.07);
impact(C.frase[2], 0.4);
impact(C.final, 1.05); logoSonoro(C.final, 0.15); cymbal(C.final, 0.13, 3);
impact(C.fecho, 0.75); logoSonoro(C.fecho, 0.11); cymbal(C.fecho, 0.09, 1.5);
for (const m of [50, 62, 69, 74, 78]) bell(C.fecho, m, 0.035, 0, 1.5);

// efeitos de interface, bem discretos
whoosh(C.nome, 0.11, 0.7);
whoosh(C.mascote, 0.13, 0.8, -1);
C.pecas.forEach((t, i) => blip(t, 86 + [0, 3, 5, 7, 10, 12][i], 0.05, i % 2 ? 0.5 : -0.5));
whoosh(C.salto, 0.12, 0.45);
C.telas.forEach((t, i) => whoosh(t, 0.17, 0.55, i % 2 ? -1 : 1));
C.detalhes.forEach((t, i) => blip(t, 90 + (i % 3) * 4, 0.045, i % 2 ? 0.35 : -0.35));
whoosh(C.frase[0], 0.17, 0.7, -1);
whoosh(C.frase[1], 0.07, 0.4);
whoosh(C.heroi + 0.2, 0.1, 0.7);
whoosh(C.assinatura + 0.15, 0.1, 0.6, -1);

// ---------- efeitos de espaço ----------
// eco em ping-pong de colcheia pontuada
const D = Math.round(0.375 * SR);
for (let i = D; i < N; i++) {
  echo[0][i] += echo[1][i - D] * 0.34;
  echo[1][i] += echo[0][i - D] * 0.34;
}
const wet = bus();
for (let i = D; i < N; i++) { wet[0][i] = echo[1][i - D] * 0.5; wet[1][i] = echo[0][i - D] * 0.5; }
// reverb (Freeverb)
for (let ch = 0; ch < 2; ch++) {
  const sc = (n) => Math.round((n + ch * 23) * (SR / 44100));
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((n) => ({ b: new Float32Array(sc(n)), i: 0, s: 0 }));
  const alls = [556, 441, 341, 225].map((n) => ({ b: new Float32Array(sc(n)), i: 0 }));
  const hp = svf();
  for (let i = 0; i < N; i++) {
    const x = hp(verb[ch][i] + wet[ch][i] * 0.3, 220).hp * 0.03;
    let y = 0;
    for (const c of combs) { const o = c.b[c.i]; c.s = o * 0.72 + c.s * 0.28; c.b[c.i] = x + c.s * 0.86; c.i = (c.i + 1) % c.b.length; y += o; }
    for (const a of alls) { const o = a.b[a.i]; a.b[a.i] = y + o * 0.5; a.i = (a.i + 1) % a.b.length; y = o - y; }
    wet[ch][i] += y * 0.9;
  }
}

// ---------- mixagem e master ----------
// bombeado: a música abaixa um pouco a cada bumbo
const duck = new Float32Array(N).fill(1);
for (const k of kicks) for (let i = 0; i < SR * 0.3; i++) {
  const j = Math.round(k * SR) + i;
  if (j < N) duck[j] = Math.min(duck[j], 1 - 0.42 * Math.min(1, i / 240) * Math.exp(-(i / SR) * 11));
}
const out = bus();
for (let ch = 0; ch < 2; ch++) {
  const hp = svf(), air = svf();
  for (let i = 0; i < N; i++) {
    const m = (music[ch][i] + wet[ch][i]) * duck[i] + drums[ch][i] * 0.85 + fx[ch][i] * 0.8;
    const x = hp(m, 28).hp;
    out[ch][i] = x + air(x, 7000).hp * 0.18;
  }
}
// ganho para o volume alvo e limitador com antecipação (teto de -1,4 dB)
const GAIN = Number(process.env.GANHO ?? 1.34), CEIL = 0.85, LOOK = Math.round(0.004 * SR);
const need = new Float32Array(N);
for (let i = 0; i < N; i++) { const p = Math.max(Math.abs(out[0][i]), Math.abs(out[1][i])) * GAIN; need[i] = p > CEIL ? CEIL / p : 1; }
const buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
let g = 1, reduced = 0;
for (let i = 0; i < N; i++) {
  let target = 1;
  for (let j = i; j < Math.min(N, i + LOOK); j++) if (need[j] < target) target = need[j];
  g = target < g ? g + (target - g) * 0.04 : g + (target - g) * 0.00012;
  const k = Math.min(g, need[i]);
  if (k < 0.7) reduced++;
  const fade = Math.min(1, i / 600, (N - 1 - i) / (SR * 0.7));
  for (let ch = 0; ch < 2; ch++) buf.writeInt16LE(Math.round(clamp(out[ch][i] * GAIN * k * fade, -CEIL, CEIL) * 32767), 44 + i * 4 + ch * 2);
}
const file = process.argv[2] ?? "trilha.wav";
writeFileSync(file, buf);
// nível de graves, médios e agudos a cada quadro (60/s): as barras do logo dançam com a música
const FR = 60, bands = { low: [svf(), 180, "lp"], mid: [svf(), 900, "bp"], high: [svf(), 5000, "hp"] }, nivel = {};
for (const [name, [f, cut, type]] of Object.entries(bands)) {
  const rms = [];
  for (let k = 0; k < LEN * FR; k++) {
    let sum = 0;
    const a = Math.round((k * SR) / FR), z = Math.round(((k + 1) * SR) / FR);
    for (let i = a; i < z; i++) sum += f((out[0][i] + out[1][i]) / 2, cut, 0.8)[type] ** 2;
    rms.push(Math.sqrt(sum / (z - a)));
  }
  const ref = [...rms].sort((x, y) => x - y)[Math.floor(rms.length * 0.985)];
  let e = 0;
  const env = rms.map((v) => (e = Math.max(Math.min(1, v / ref), e * Math.exp(-11 / FR))));
  // relativo ao trecho (±0,75 s): no clímax, todo alto, as barras ainda batem com cada tempo
  nivel[name] = env.map((v, k) => { const near = Math.max(...env.slice(Math.max(0, k - 45), k + 45)); return +(Math.min(1, v / near) ** 1.6 * (0.45 + 0.55 * near)).toFixed(3); });
}
writeFileSync(join(dirname(file), "nivel.js"), `globalThis.NIVEL = ${JSON.stringify(nivel)};
`);
console.log("trilha:", file, `(limitador forte em ${((reduced / N) * 100).toFixed(1)}% do tempo)`);
