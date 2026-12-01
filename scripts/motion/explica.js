// Motor dos vídeos explicativos (monitores.html, cortes.html): telas reais do app (telas/*.jpg, de capturar.ts)
// num cartão com câmera, cursor e cliques, legendas por passo, o Alxinho e o fecho com a marca.
// A página define S (o roteiro) antes de carregar este arquivo. Cada quadro é desenhado por seek(t).
const W = 1080, H = 1920, CARD = { x: 40, y: 600, w: 1000, h: 1060 };
window.FPS = 30;
const $ = (id) => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, p) => a + (b - a) * p;
const outCubic = (p) => 1 - (1 - p) ** 3;
const inCubic = (p) => p ** 3;
const inOut = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const outExpo = (p) => (p >= 1 ? 1 : 1 - 2 ** (-10 * p));
const spring = (p) => (p >= 1 ? 1 : 1 - Math.exp(-6.5 * p) * Math.cos(7.5 * p) * (1 - p));
const hit = (t, a, k = 5) => (t >= a ? Math.exp(-(t - a) * k) : 0);
const beat = (t) => Math.exp(-(((t % 0.5) + 0.5) % 0.5) * 9); // 120 BPM nas duas trilhas
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const style = (el, o) => Object.assign(el.style, o);
const add = (parent, html) => { parent.insertAdjacentHTML("beforeend", html); return parent.lastElementChild; };

// caixa [x, y, w, h] em px da tela capturada (1440 × 900): "tela:nome" vem de telas/pontos.js
const rectOf = (r) => (typeof r === "string" ? PONTOS[r.split(":")[0]][r.slice(r.indexOf(":") + 1)] : r);

// ---------- montagem ----------
const stage = $("stage");
stage.innerHTML = `
  <canvas id="bg" width="${W}" height="${H}"></canvas>
  <div id="caps"></div>
  <div id="card"><div id="screen"></div><div id="ov"></div></div>
  <div id="dots"></div>
  <div id="badges"></div>
  <div id="end">
    <div id="sym"><svg viewBox="0 0 26 26"><rect id="sq" width="26" height="26" rx="8" fill="#2f5bff"/><rect class="bar" x="6.5" y="7" width="3" height="12" rx="1.5" fill="#fff"/><rect class="bar" x="11.5" y="4.5" width="3" height="17" rx="1.5" fill="#fff"/><rect class="bar" x="16.5" y="9" width="3" height="8" rx="1.5" fill="#fff"/></svg></div>
    <div id="word"><b>ALX</b><em>clips</em></div>
    <div id="tag" class="mask"><span></span></div>
  </div>
  <div id="pets"></div>
  <canvas id="fx" width="${W}" height="${H}"></canvas>`;
const screen = $("screen"), ov = $("ov");
const shotImgs = S.shots.map(([, name]) => add(screen, `<img src="telas/${name}.jpg">`));
const typeImg = S.type ? add(screen, `<img src="telas/${S.type.to}.jpg">`) : null;
const focusEls = (S.focus ?? []).map(() => add(ov, `<div class="focus"></div>`));
const ring = add(ov, `<div class="ring"></div>`);
const cursor = add(ov, `<svg class="cursor" viewBox="0 0 24 24"><path d="M4 2 L4 20 L9 15.5 L12.5 22 L15.5 20.6 L12.2 14.2 L19 14 Z" fill="#fff" stroke="#0a0a0b" stroke-width="1.3" stroke-linejoin="round"/></svg>`);
const caps = S.caps.map(([, kicker, ...lines]) => add($("caps"), `<div class="cap"><div class="kicker mask"><span>${kicker}</span></div>${lines.map((l, i) => `<div class="title mask${i ? " acc" : ""}"><span>${l}</span></div>`).join("")}</div>`));
const dots = Array.from({ length: S.total }, () => add($("dots"), `<i></i>`));
const badges = (S.badges ?? []).map(([, , html]) => add($("badges"), `<div class="badge">${html}</div>`));
const pets = (S.pets ?? []).map(([, , pose]) => add($("pets"), `<img src="../../apps/web/public/mascote/${pose}.webp">`));
$("tag").firstElementChild.innerHTML = S.tag;
const BARS = [...document.querySelectorAll("#sym .bar")];

// texto que sobe de dentro da máscara e some subindo
const rise = (el, t, a, out = 99, d = 0.6) => {
  const s = el.querySelector(":scope > span") ?? el.firstElementChild, p = outExpo(prog(t, a, a + d)), q = inCubic(prog(t, out, out + 0.28));
  style(s, { transform: `translateY(${(1 - p) * 115 - q * 115}%)`, opacity: t < a ? 0 : 1 - q, filter: p < 0.98 ? `blur(${(1 - p) * 7}px)` : "" });
};

// ---------- câmera sobre a tela ----------
const FULL = { cx: 720, cy: 450, z: CARD.w / 1440 };
const fit = (k) => {
  if (k.full) return FULL;
  const [x, y, w, h] = rectOf(k.r), pad = k.pad ?? 40;
  return { cx: x + w / 2, cy: y + h / 2, z: Math.min(k.z ?? 9, CARD.w / (w + pad * 2), CARD.h / (h + pad * 2), 2) };
};
function camAt(t) {
  let from = fit(S.cam[0][2]), to = from, p = 1, since = 0;
  for (let i = 0; i < S.cam.length; i++) {
    const [a, b, k] = S.cam[i];
    if (t < a) break;
    from = i ? fit(S.cam[i - 1][2]) : fit(k); to = fit(k); p = inOut(prog(t, a, b)); since = Math.max(0, t - b);
  }
  const z = Math.exp(lerp(Math.log(from.z), Math.log(to.z), p)) * (1 + 0.012 * Math.min(since, 4)); // deriva lenta: a tela nunca fica parada
  const half = (n, size) => (size * z > n ? [n / 2 / z, size - n / 2 / z] : [size / 2, size / 2]);
  const [x0, x1] = half(CARD.w, 1440), [y0, y1] = half(CARD.h, 900);
  return { cx: clamp(lerp(from.cx, to.cx, p), x0, x1), cy: clamp(lerp(from.cy, to.cy, p), y0, y1), z };
}
const toCard = (c, sx, sy) => [CARD.w / 2 + (sx - c.cx) * c.z, CARD.h / 2 + (sy - c.cy) * c.z];
const aim = (g) => { if (Array.isArray(g) && g.length === 2) return g; const [x, y, w, h] = rectOf(g); return [x + w * 0.55, y + h * 0.62]; };

// ---------- fundo ----------
const bg = $("bg").getContext("2d"), fx = $("fx").getContext("2d");
function glow(g, x, y, r, a, color = "47,91,255") {
  if (a <= 0.003) return;
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${color},${a})`); gr.addColorStop(0.5, `rgba(${color},${a * 0.33})`); gr.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}
const PARTS = Array.from({ length: 46 }, (_, i) => ({ x: rnd(i) * W, y: rnd(i + 50) * H, s: 1.5 + rnd(i + 90) * 3, v: 10 + rnd(i + 130) * 26, f: rnd(i + 170) * 6.3 }));
function background(t) {
  bg.fillStyle = "#0a0a0b"; bg.fillRect(0, 0, W, H);
  const pulse = t > (S.beatFrom ?? 0) ? beat(t) : 0;
  glow(bg, 540 + Math.sin(t * 0.3) * 90, 1150, 1100, 0.2 + 0.05 * pulse);
  glow(bg, 950 + Math.cos(t * 0.25) * 60, 120, 760, 0.12, "30,60,190");
  glow(bg, 80, 1820, 700, 0.1, "30,60,190");
  bg.strokeStyle = "rgba(255,255,255,.028)"; bg.lineWidth = 2;
  const off = (t * 18) % 120;
  for (let x = -120 + off; x < W + 120; x += 120) { bg.beginPath(); bg.moveTo(x, 0); bg.lineTo(x, H); bg.stroke(); }
  for (let y = -120 + off; y < H + 120; y += 120) { bg.beginPath(); bg.moveTo(0, y); bg.lineTo(W, y); bg.stroke(); }
  for (const [i, p] of PARTS.entries()) {
    const y = (((p.y - t * p.v) % H) + H) % H, a = (0.25 + 0.35 * Math.sin(t * 1.3 + p.f) ** 2) * (i % 3 ? 1 : 0.6);
    bg.fillStyle = `rgba(143,168,255,${a})`; bg.beginPath(); bg.arc(p.x + Math.sin(t * 0.6 + p.f) * 14, y, p.s, 0, 6.2832); bg.fill();
  }
  const v = bg.createRadialGradient(540, 960, 600, 540, 960, 1300);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.55)"); bg.fillStyle = v; bg.fillRect(0, 0, W, H);
}

// ---------- fecho com a marca ----------
function layout() {
  $("end").style.display = "block"; // medir o texto precisa dele na tela
  const w = $("word"); w.style.fontSize = "100px"; const ratio = w.getBoundingClientRect().width / 100;
  const size = Math.min(190, 860 / (1 + 1 / 3 + (22 / 30) * ratio)), font = (size * 22) / 30; // proporções da marca do site
  w.style.fontSize = `${font}px`;
  const left = 540 - (size + size / 3 + ((22 / 30) * ratio * size)) / 2;
  style($("sym"), { width: `${size}px`, height: `${size}px`, left: `${left}px`, top: `${640 - size / 2}px` });
  const box = w.getBoundingClientRect(), parts = [];
  for (const el of w.children) for (let i = 0; i < el.textContent.length; i++) {
    const r = document.createRange(); r.setStart(el.firstChild, i); r.setEnd(el.firstChild, i + 1);
    parts.push(`<span class="lt" style="left:${r.getBoundingClientRect().left - box.left}px; color:${el.tagName === "B" ? "var(--text)" : "var(--soft)"}">${el.textContent[i]}</span>`);
  }
  style(w, { width: `${box.width}px`, height: `${box.height}px`, left: `${left + size * 4 / 3}px`, top: `${640 - font * 0.66}px` }); w.innerHTML = parts.join("");
}
function endCard(t) {
  const a = S.end, on = t >= a - 0.05;
  $("end").style.display = on ? "block" : "none";
  if (!on) return;
  const p = outExpo(prog(t, a, a + 0.7));
  style($("sym"), { transform: `scale(${lerp(0.4, 1, spring(prog(t, a, a + 0.9)))})`, opacity: clamp(p * 3) });
  $("sym").style.boxShadow = `0 0 ${90 + 60 * hit(t, a, 2)}px rgba(47,91,255,${0.35 + 0.3 * hit(t, a, 2)})`;
  // barras: equalizador no ritmo e, no fim, o desenho exato do logo
  const eq = inOut(prog(t, a + 0.7, a + 1.2)) * (1 - inOut(prog(t, 29, 29.5)));
  [[12, 0], [17, 1], [8, 2]].forEach(([h0, i]) => {
    const grow = outExpo(prog(t, a + 0.1 + i * 0.08, a + 0.7 + i * 0.08));
    const wav = 0.65 + 0.55 * (0.5 + 0.5 * Math.sin(t * 9 + i * 2.1)) * (0.5 + 0.5 * beat(t + i * 0.12));
    const h = Math.min(22, Math.max(3, h0 * grow * lerp(1, wav, eq)));
    BARS[i].setAttribute("height", h); BARS[i].setAttribute("y", 13 - h / 2);
  });
  $("word").querySelectorAll(".lt").forEach((el, i) => {
    const s = a + 0.35 + i * 0.045, q = outExpo(prog(t, s, s + 0.6));
    style(el, { transform: `translateY(${(1 - q) * 0.6}em)`, opacity: q, filter: q < 0.97 ? `blur(${(1 - q) * 8}px)` : "" });
  });
  rise($("tag"), t, a + 0.9, 99, 0.7);
}

// ---------- quadro ----------
function seek(t) {
  background(t);
  fx.clearRect(0, 0, W, H);

  // legendas: cada uma fica até a próxima
  S.caps.forEach(([a], i) => {
    const b = S.caps[i + 1]?.[0] ?? (S.end - 0.05), el = caps[i], on = t >= a - 0.05 && t < b;
    el.style.display = on ? "block" : "none";
    if (on) [...el.children].forEach((m, j) => rise(m, t, a + j * 0.08, b - 0.32 + j * 0.03, 0.55));
  });

  // cartão
  const [c0, c1] = S.card, inP = outExpo(prog(t, c0, c0 + 0.7)), outP = inCubic(prog(t, c1 - 0.35, c1));
  const card = $("card"), onCard = t >= c0 && t < c1;
  card.style.display = onCard ? "block" : "none";
  if (onCard) {
    style(card, { transform: `translateY(${(1 - inP) * 260}px) scale(${lerp(0.92, 1, inP) * (1 - outP * 0.12)})`, opacity: clamp(inP * 1.6) * (1 - outP), filter: outP > 0.02 ? `blur(${outP * 14}px)` : "" });
    const c = camAt(t);
    style(screen, { transform: `translate(${CARD.w / 2 - c.cx * c.z}px, ${CARD.h / 2 - c.cy * c.z}px) scale(${c.z})` });
    let cur = 0;
    S.shots.forEach(([a], i) => { if (t >= a) cur = i; });
    S.shots.forEach(([a, , mode], i) => { shotImgs[i].style.opacity = i === cur ? (mode === "corte" ? 1 : prog(t, a, a + 0.3)) : i === cur - 1 ? 1 : 0; });
    if (typeImg) {
      const { t0, t1, r } = S.type, [x, y, w, h] = r, q = prog(t, t0, t1);
      typeImg.style.opacity = t >= t0 && t < t1 + 0.4 ? 1 : 0;
      typeImg.style.clipPath = `inset(${y}px ${1440 - x - w * q}px ${900 - y - h}px ${x}px)`;
    }
    (S.focus ?? []).forEach(([a, b, r], i) => {
      const el = focusEls[i], on = t >= a && t < b;
      el.style.display = on ? "block" : "none";
      if (!on) return;
      const [x, y, w, h] = rectOf(r), [px, py] = toCard(c, x, y), k = outExpo(prog(t, a, a + 0.4)), o = 1 - prog(t, b - 0.25, b);
      style(el, { left: `${px - 10}px`, top: `${py - 10}px`, width: `${w * c.z + 20}px`, height: `${h * c.z + 20}px`, opacity: k * o, transform: `scale(${lerp(1.08, 1, k) + 0.012 * beat(t)})` });
    });
    // cursor: anda entre os pontos próximos, some nos intervalos longos
    const i = S.cursor.findIndex(([a]) => a > t);
    let pos = null;
    if (i > 0 && S.cursor[i][0] - S.cursor[i - 1][0] <= 2.6) {
      const [a, ga] = S.cursor[i - 1], [b, gb] = S.cursor[i], p = inOut(prog(t, a, b)), A = aim(ga), B = aim(gb);
      pos = toCard(c, lerp(A[0], B[0], p), lerp(A[1], B[1], p));
    }
    const cl = S.clicks.find((k) => t >= k && t < k + 0.45);
    cursor.style.opacity = pos ? 1 : 0;
    if (pos) style(cursor, { transform: `translate(${pos[0] - 10}px, ${pos[1] - 5}px) scale(${cl !== undefined && t < cl + 0.12 ? 0.82 : 1})` });
    if (cl !== undefined && pos) { const p = prog(t, cl, cl + 0.45); style(ring, { opacity: 1 - p, transform: `translate(${pos[0]}px, ${pos[1]}px) scale(${0.3 + p * 1.1})` }); } else ring.style.opacity = 0;
  }

  // passos
  const step = [...S.steps].reverse().find(([a]) => t >= a)?.[1] ?? 0, dOn = t >= S.steps[0][0] && t < S.end - 0.2;
  $("dots").style.opacity = dOn ? clamp(prog(t, S.steps[0][0], S.steps[0][0] + 0.4)) * (1 - prog(t, S.end - 0.5, S.end - 0.2)) : 0;
  dots.forEach((d, i) => { d.className = i + 1 === step ? "on" : i + 1 < step ? "done" : ""; });

  // selos (tecla, números) e Alxinho
  (S.badges ?? []).forEach(([a, b, , x, y], i) => {
    const el = badges[i], on = t >= a && t < b, p = spring(prog(t, a, a + 0.6)), o = 1 - prog(t, b - 0.2, b);
    el.style.display = on ? "block" : "none";
    if (on) style(el, { left: `${x}px`, top: `${y}px`, opacity: clamp(p * 2) * o, transform: `translate(-50%, -50%) scale(${lerp(0.6, 1, p) * (1 - 0.06 * hit(t, a + 0.35, 9))})` });
  });
  (S.pets ?? []).forEach(([a, b, , x, feet, h], i) => {
    const el = pets[i], on = t >= a && t < b;
    el.style.display = on ? "block" : "none";
    if (!on) return;
    const up = spring(prog(t, a, a + 0.8)), down = inCubic(prog(t, b - 0.35, b));
    style(el, { height: `${h}px`, left: `${x - h * 0.43}px`, top: `${feet - h + (1 - up) * 500 + down * 600 - 14 * beat(t) * up}px`, opacity: clamp(prog(t, a, a + 0.15)), transform: `rotate(${2 * Math.sin(t * Math.PI)}deg)` });
  });

  endCard(t);
  for (const f of S.flashes ?? []) glow(fx, 540, 1000, 1400, 0.42 * hit(t, f, 6), "96,132,255");
}
window.seek = seek;
window.ready = Promise.all([
  Promise.all(['700 100px "Bricolage Grotesque"', '800 100px "Bricolage Grotesque"', '600 40px "Hanken Grotesk"', '800 40px "Hanken Grotesk"'].map((f) => document.fonts.load(f))),
  ...[...document.images].map((i) => i.decode()),
]).then(([fonts]) => { if (fonts.some((f) => !f.length)) throw new Error("fonte não carregou (sem internet?)"); layout(); seek(0); });
// aberta no navegador (sem ?gravar), toca em tempo real; clique para ligar o som
if (!location.search.includes("gravar")) window.ready.then(() => { const a = new Audio(S.audio); a.loop = true; addEventListener("click", () => a.play()); const t0 = performance.now(); (function loop() { seek(a.paused ? ((performance.now() - t0) / 1000) % 30 : a.currentTime); requestAnimationFrame(loop); })(); });
