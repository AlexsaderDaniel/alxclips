import { Pencil } from "lucide-react";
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

export function ClipCard({ m, selected, fresh, onPick, onEdit }: { m: Moment; selected: boolean; fresh: boolean; onPick: () => void; onEdit?: () => void }) {
  const score = scoreOf(m);
  const color = scoreColor(score);
  const expired = m.state === "expired";
  return (
    // o botão de editar fica ao lado do cartão (um botão dentro de outro não é válido em HTML)
    <div className="relative">
    <button
      onClick={onPick}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "flex w-full gap-3 rounded-[14px] border-[1.5px] p-2.5 text-left hover:bg-[#232328]",
        selected ? "border-accent bg-[#141a30]" : "border-transparent bg-[#17171a]",
        fresh && "animate-alx-in",
        expired && "opacity-65",
      )}
    >
      <Thumb assetId={m.assetId} gradient={sceneOf(m)} className={cn("flex-none rounded-[9px]", m.aspect === "16:9" ? "h-[54px] w-[96px]" : "h-[103px] w-[58px]")}>
        <span className="absolute bottom-1 right-1 rounded-[5px] bg-bg/80 px-[5px] py-px font-mono text-[11px]">{mmss((m.endTs - m.startTs) / 1000)}</span>
      </Thumb>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-[7px]">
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
          {!m.assetId && m.state === "pending" &&<span className="text-[11.5px] text-text-3">Cortando…</span>}
        </div>
        <div className={cn("truncate text-[12.5px] text-text-2", onEdit && "pr-[118px]")}>@{m.channelLogin}</div>
      </div>
    </button>
    {onEdit && (
      <button
        onClick={onEdit} title="Abre o corte no editor. Para baixar o MP4, é lá que você exporta (usa créditos)."
        className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-lg bg-accent/15 px-2.5 py-1 text-xs font-bold text-accent-soft hover:bg-accent hover:text-white active:translate-y-px"
      >
        <Pencil size={12} aria-hidden /> Editar e baixar
      </button>
    )}
    </div>
  );
}
