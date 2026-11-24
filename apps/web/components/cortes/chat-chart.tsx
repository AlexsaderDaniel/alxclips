/** Gráfico "por que a IA escolheu isso": mensagens por segundo do chat em volta do corte. */
const W = 440;
const H = 130;
const fmt = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");

export function chatStats(series: number[]) {
  const sorted = [...series].sort((a, b) => a - b);
  const base = Math.max(0.5, sorted[Math.floor(sorted.length * 0.4)] ?? 0);
  const peak = Math.max(...series);
  return { base, peak, ratio: peak / base, pk: series.indexOf(peak) };
}

export function ChatChart({ series, s, e, t }: { series: number[]; s: number; e: number; t: number }) {
  const n = series.length;
  const { base, peak, pk } = chatStats(series);
  const max = Math.max(1, peak) * 1.12;
  const X = (k: number) => (k / (n - 1)) * W;
  const Y = (v: number) => H - 8 - (v / max) * (H - 26);
  const line = "M" + series.map((v, k) => `${X(k).toFixed(1)} ${Y(v).toFixed(1)}`).join(" L");
  const area = `${line} L${W} ${H} L0 ${H} Z`;
  const cx0 = X(s + 5);
  const cx1 = X(e + 5);
  const px = X(Math.min(e, Math.max(s, t)) + 5);
  return (
    <div className="rounded-2xl border border-line bg-surface px-[18px] py-3.5">
      <div className="mb-1.5 flex items-baseline justify-between">
        <div className="font-bold">Mensagens por segundo no chat</div>
        <div className="text-xs text-text-3">por que a IA escolheu isso</div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" preserveAspectRatio="none" className="block h-[96px] w-full" role="img"
        aria-label={`Gráfico do chat: linha de base ${fmt(base)} mensagens por segundo, pico de ${fmt(peak)}.`}>
        <rect x={cx0} y="0" width={Math.max(0, cx1 - cx0)} height={H} fill="rgba(47,91,255,.1)" />
        <line x1="0" x2={W} y1={Y(base)} y2={Y(base)} stroke="#8f929d" strokeWidth="1" strokeDasharray="4 4" />
        <path d={area} fill="rgba(91,130,255,.18)" />
        <path d={line} fill="none" stroke="#8fa8ff" strokeWidth="2" strokeLinejoin="round" />
        <line x1={px} x2={px} y1="0" y2={H} stroke="#f5f6f8" strokeWidth="1" opacity=".6" />
        <circle cx={X(pk)} cy={Y(peak)} r="5" fill="#0a0a0b" stroke="#8fa8ff" strokeWidth="2.5" />
      </svg>
      <div className="mt-2.5 flex flex-wrap gap-[18px] text-[12.5px] text-text-2">
        <span className="flex items-center gap-[7px]"><span className="w-3.5 border-t-2 border-dashed border-text-3" />Linha de base <b className="text-text">{fmt(base)}/s</b></span>
        <span className="flex items-center gap-[7px]"><span className="h-[9px] w-[9px] rounded-full border-[2.5px] border-accent-soft" />Pico <b className="text-text">{fmt(peak)}/s</b></span>
        <span><b className="text-accent-soft">{fmt(peak / base)}×</b> a linha de base</span>
      </div>
    </div>
  );
}

export { fmt as fmtNum };
