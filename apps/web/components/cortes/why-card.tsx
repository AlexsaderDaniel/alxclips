import { Hand, Laugh, MessageSquare, Volume2, type LucideIcon } from "lucide-react";

const ICON: Record<string, LucideIcon> = { chat_spike: MessageSquare, laughter: Laugh, hype: Volume2, scream: Volume2, manual: Hand };
const TITLE: Record<string, string> = { chat_spike: "Pico de chat", laughter: "Risada coletiva", hype: "Pico de volume", scream: "Grito no áudio", manual: "Corte manual" };

const KEYS = [
  { k: "A", l: "Aprovar" },
  { k: "D", l: "Descartar" },
  { k: "J", l: "Próximo" },
  { k: "K", l: "Anterior" },
  { k: "Espaço", l: "Reproduzir" },
  { k: "← →", l: "±5 s" },
];

/** O que a pontuação significa, conforme o tipo do corte. */
function scoreNote(reason: string): string | null {
  if (reason === "manual") return null;
  const what = reason === "hype" || reason === "scream" ? "o som subiu em relação ao volume normal" : "o chat acelerou em relação ao ritmo normal";
  return `quanto ${what} desta live (0 a 100). Serve para ordenar a revisão, não é nota de qualidade.`;
}

/** Por que a IA marcou este momento, o que a pontuação quer dizer e os atalhos: um cartão vertical, feito para ficar ao lado da prévia. */
export function WhyCard({ reason, score, detail }: { reason: string; score: number; detail: string }) {
  const Icon = ICON[reason] ?? MessageSquare;
  const note = scoreNote(reason);
  return (
    <aside className="flex max-h-[max(340px,calc(100vh_-_416px))] w-full flex-col gap-3 overflow-auto rounded-2xl border border-line bg-surface p-4" aria-label="Por que a IA marcou este momento">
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
        <p className="mt-2 text-[13px] leading-normal text-text-2">{detail}</p>
      </div>

      {note && (
        <p className="rounded-xl bg-surface-2 px-3 py-2.5 text-[12.5px] leading-normal text-text-2">
          <b className="text-text">Pontuação {score}:</b> {note}
        </p>
      )}

      <ul className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-3.5 text-[12px] text-text-2" aria-label="Atalhos do teclado">
        {KEYS.map((k) => (
          <li key={k.k} className="flex items-center gap-2.5">
            <kbd className="min-w-[40px] rounded-md border border-b-2 border-line-2 bg-surface-3 px-1.5 py-px text-center font-mono text-[11px] text-text">{k.k}</kbd>
            {k.l}
          </li>
        ))}
      </ul>
    </aside>
  );
}
