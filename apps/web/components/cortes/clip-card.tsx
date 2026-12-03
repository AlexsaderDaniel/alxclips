import { memo } from "react";
import { timeLeft } from "@/lib/time-left";
import { cn } from "@/lib/cn";
import { gradient, hueOf, mmss } from "@/lib/gradient";
import { ReasonChip } from "@/components/ui/chips";
import { Thumb } from "@/components/ui/thumb";

export type Moment = {
  id: string;
  monitorId: string;
  score: number;
  reason: string;
  state: string;
  startTs: number;
  endTs: number;
  assetId?: string;
  /** Quando o vídeo do corte é apagado (ms). */
  expiresAt?: number;
  channelLogin?: string;
  aspect?: "9:16" | "16:9";
};

export const scoreOf = (m: Moment) => Math.round(m.score * 100);
export const scoreColor = (n: number) => (n >= 80 ? "#5fd38d" : n >= 60 ? "#f2c14e" : "#9aa0ad");
export const sceneOf = (m: Moment) => gradient(hueOf(m.channelLogin ?? m.monitorId), parseInt(m.id.slice(0, 4), 16) % 40);

export function ago(ts: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return `há ${s} s`;
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return `há ${Math.round(s / 86400)} d`;
}

/** `order`: só no modo de seleção; o número é a posição do corte na montagem, null = não marcado. */
/** `memo`: a lista não se redesenha a cada atualização do tempo da prévia; por isso `onPick` precisa ser estável. */
export const ClipCard = memo(function ClipCard({ m, selected, fresh, order, onPick }: { m: Moment; selected: boolean; fresh: boolean; order?: number | null; onPick: (m: Moment) => void }) {
  const score = scoreOf(m);
  const color = scoreColor(score);
  const expired = m.state === "expired";
  return (
    <button
      onClick={() => onPick(m)}
      aria-current={selected ? "true" : undefined}
      aria-pressed={order === undefined ? undefined : order !== null}
      className={cn(
        "relative flex gap-3 rounded-[14px] border-[1.5px] p-2.5 text-left hover:bg-[#232328]",
        selected ? "border-accent bg-[#141a30]" : "border-transparent bg-[#17171a]",
        fresh && "animate-alx-in",
        expired && "opacity-65",
      )}
    >
      {order !== undefined && (
        <span className={cn("absolute left-1 top-1 z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 font-mono text-[13px] font-bold shadow-lg", order ? "border-white bg-accent text-white" : "border-text-3 bg-bg/80")}>
          {order}
          <span className="sr-only">{order ? "º da montagem" : "não marcado"}</span>
        </span>
      )}
      {/* coluna da miniatura: a imagem no formato do corte e o canal logo abaixo */}
      <div className="flex w-[96px] flex-none flex-col items-center justify-center gap-1.5">
        <Thumb assetId={m.assetId} gradient={sceneOf(m)} className={cn("flex-none rounded-[9px]", m.aspect === "16:9" ? "h-[54px] w-[96px]" : "h-[103px] w-[58px]")}>
          <span className="absolute bottom-1 right-1 rounded-[5px] bg-bg/80 px-[5px] py-px font-mono text-[11px]">{mmss((m.endTs - m.startTs) / 1000)}</span>
        </Thumb>
        <div className="w-full truncate text-center text-[12px] text-text-2">@{m.channelLogin}</div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-[9px]">
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[26px] font-extrabold leading-none" style={{ color }}>{score}</span>
          <span className="text-[11px] text-text-3">pontuação</span>
          <span className="flex-1" />
          <span className="text-xs text-text-3">{ago(m.startTs)}</span>
        </div>
        <div className="h-[5px] overflow-hidden rounded-[9px] bg-line"><div className="h-full rounded-[9px]" style={{ width: `${score}%`, background: color }} /></div>
        <div className="flex flex-wrap items-center gap-2">
          <ReasonChip reason={m.reason} />
          {expired && <span className="text-[11.5px] font-semibold text-danger-text">Expirado</span>}
          {m.assetId && m.expiresAt && <span className="text-[11.5px] text-warning-text" title="Prazo para o vídeo ser apagado">{timeLeft(m.expiresAt)}</span>}
          {!m.assetId && m.state === "pending" &&<span className="text-[11.5px] text-text-3">Cortando…</span>}
        </div>
      </div>
    </button>
  );
});
