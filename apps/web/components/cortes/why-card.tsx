import { Hand, Laugh, MessageSquare, Volume2, type LucideIcon } from "lucide-react";

const ICON: Record<string, LucideIcon> = { chat_spike: MessageSquare, laughter: Laugh, hype: Volume2, scream: Volume2, manual: Hand };
const TITLE: Record<string, string> = { chat_spike: "Pico de chat", laughter: "Risada coletiva", hype: "Pico de volume", scream: "Grito no áudio", manual: "Corte manual" };

const KEYS = [
  { k: "A", l: "Aprovar" },
  { k: "D", l: "Descartar" },
  { k: "J / K", l: "Próximo / anterior" },
  { k: "Espaço", l: "Reproduzir" },
  { k: "← →", l: "±5 s" },
];

/** O que a pontuação significa, conforme o tipo do corte. */
function scoreNote(reason: string): string | null {
  if (reason === "manual") return null;
  const what = reason === "hype" || reason === "scream" ? "o som subiu em relação ao volume normal" : "o chat acelerou em relação ao ritmo normal";
  return `quanto ${what} desta live (0 a 100). Serve para ordenar a revisão, não é nota de qualidade.`;
}

/** Por que a IA marcou este momento, o que a pontuação quer dizer e os atalhos do teclado, num cartão só. */
export function WhyCard({ reason, score, detail }: { reason: string; score: number; detail: string }) {
  const Icon = ICON[reason] ?? MessageSquare;
  const note = scoreNote(reason);
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3.5">
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-accent/15 text-accent-soft" aria-hidden>
          <Icon size={17} />
        </div>
        <div className="min-w-0 text-[13px] leading-normal text-text-2">
          <div className="font-bold text-text">{TITLE[reason] ?? "Momento detectado"} <span className="font-normal text-text-3">· por que a IA marcou</span></div>
          <p className="mt-0.5">{detail}</p>
          {note && <p className="mt-1.5 text-text-3"><b className="font-semibold text-text-2">Pontuação {score}:</b> {note}</p>}
        </div>
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-3.5 gap-y-1.5 border-t border-line pt-3 text-[12px] text-text-3" aria-label="Atalhos do teclado">
        {KEYS.map((k) => (
          <li key={k.k} className="flex items-center gap-1.5">
            <kbd className="rounded border border-b-2 border-line-2 bg-surface-3 px-1.5 text-center font-mono text-[11px] text-text">{k.k}</kbd>
            {k.l}
          </li>
        ))}
      </ul>
    </div>
  );
}
