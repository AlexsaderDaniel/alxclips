import { Hand, Laugh, MessageSquare, Volume2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { scoreColor } from "./clip-card";

const ICON: Record<string, LucideIcon> = { chat_spike: MessageSquare, laughter: Laugh, hype: Volume2, scream: Volume2, manual: Hand };
const TITLE: Record<string, string> = { chat_spike: "Pico de chat", laughter: "Risada coletiva", hype: "Pico de volume", scream: "Grito no áudio", manual: "Corte manual" };

const KEYS: { k: string; l: string; act?: "approve" | "discard" }[] = [
  { k: "A", l: "Aprovar", act: "approve" },
  { k: "D", l: "Descartar", act: "discard" },
  { k: "J", l: "Próximo" },
  { k: "K", l: "Anterior" },
  { k: "Espaço", l: "Reproduzir" },
  { k: "← →", l: "±5 s" },
];

/** O que a pontuação significa, conforme o tipo do corte. */
function scoreNote(reason: string): string | null {
  if (reason === "manual") return null;
  const what = reason === "hype" || reason === "scream" ? "o som subiu em relação ao volume normal" : "o chat acelerou em relação ao ritmo normal";
  return `${what} desta live (de 0 a 100). Serve para ordenar a revisão, não é nota de qualidade.`;
}

/** Por que a IA marcou este momento, o que a pontuação quer dizer e os atalhos: um cartão vertical, feito para ficar ao lado da prévia. */
export function WhyCard({ reason, score, detail, onApprove, onDiscard }: { reason: string; score: number; detail: string; onApprove?: () => void; onDiscard?: () => void }) {
  const Icon = ICON[reason] ?? MessageSquare;
  const note = scoreNote(reason);
  return (
    <aside className="flex max-h-[max(340px,calc(100vh_-_416px))] w-full flex-1 flex-col justify-between gap-4 overflow-auto rounded-2xl border border-line bg-surface p-5" aria-label="Por que a IA marcou este momento">
      <div>
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-accent/15 text-accent-soft" aria-hidden>
            <Icon size={17} />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase leading-tight tracking-[.08em] text-text-3">Por que a IA marcou</div>
            <div className="text-base font-bold leading-tight">{TITLE[reason] ?? "Momento detectado"}</div>
          </div>
        </div>
        <p className="mt-3 text-[14px] leading-normal text-text-2">{detail}</p>
      </div>

      {note && (
        <div className="rounded-xl bg-surface-2 px-3.5 py-3">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-[34px] font-extrabold leading-none" style={{ color: scoreColor(score) }}>{score}</span>
            <span className="text-[12px] text-text-3">pontuação</span>
          </div>
          <div className="mt-2 h-[5px] overflow-hidden rounded-[9px] bg-line"><div className="h-full rounded-[9px]" style={{ width: `${score}%`, background: scoreColor(score) }} /></div>
          <p className="mt-2.5 text-[12.5px] leading-normal text-text-3 [@media(max-height:820px)]:hidden">Quanto {note}</p>
        </div>
      )}

      <ul className="grid grid-cols-2 gap-x-3 gap-y-3 border-t border-line pt-4 text-[12.5px] text-text-2" aria-label="Atalhos do teclado">
        {KEYS.map((k) => {
          const keycap = <kbd className="min-w-[40px] rounded-md border border-b-2 border-line-2 bg-surface-3 px-1.5 py-px text-center font-mono text-[11px] text-text">{k.k}</kbd>;
          if (!k.act) return <li key={k.k} className="flex items-center gap-2.5">{keycap}{k.l}</li>;
          // Aprovar e Descartar são botões (clicáveis) e também atalhos de teclado
          const onClick = k.act === "approve" ? onApprove : onDiscard;
          return (
            <li key={k.k}>
              <button
                onClick={onClick} disabled={!onClick}
                className={cn(
                  "-mx-1.5 -my-1 flex w-[calc(100%+12px)] items-center gap-2.5 rounded-lg px-1.5 py-1 text-left font-semibold transition disabled:cursor-default disabled:font-normal disabled:opacity-45",
                  k.act === "approve" ? "enabled:text-success-text enabled:hover:bg-success/15" : "enabled:hover:bg-danger/10 enabled:hover:text-danger-text",
                )}
              >
                {keycap}{k.l}
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
