import { Hand, Laugh, MessageSquare, Volume2, type LucideIcon } from "lucide-react";

const ICON: Record<string, LucideIcon> = { chat_spike: MessageSquare, laughter: Laugh, hype: Volume2, scream: Volume2, manual: Hand };
const TITLE: Record<string, string> = { chat_spike: "Pico de chat", laughter: "Risada coletiva", hype: "Pico de volume", scream: "Grito no áudio", manual: "Corte manual" };

const KEYS = [
  { k: "A", l: "Aprovar" },
  { k: "D", l: "Descartar" },
  { k: "J", l: "Próximo corte" },
  { k: "K", l: "Corte anterior" },
  { k: "Espaço", l: "Reproduzir / pausar" },
  { k: "← →", l: "Voltar / avançar 5 s" },
];

/** O que a pontuação significa, conforme o tipo do corte. */
function scoreNote(reason: string): string | null {
  if (reason === "manual") return null;
  const what = reason === "hype" || reason === "scream" ? "o som subiu em relação ao volume normal" : "o chat acelerou em relação ao ritmo normal";
  return `quanto ${what} desta live (de 0 a 100). Serve para ordenar o que revisar primeiro; não é uma nota de qualidade.`;
}

/** Por que a IA marcou este momento, o que a pontuação quer dizer e os atalhos do teclado, num cartão só. */
export function WhyCard({ reason, score, detail }: { reason: string; score: number; detail: string }) {
  const Icon = ICON[reason] ?? MessageSquare;
  const note = scoreNote(reason);
  return (
    <div className="rounded-2xl border border-line bg-surface p-[18px]">
      <div className="flex items-start gap-3.5">
        <div className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-accent/15 text-accent-soft" aria-hidden>
          <Icon size={20} />
        </div>
        <div className="min-w-0">
          <div className="text-[11.5px] font-bold uppercase tracking-[.08em] text-text-3">Por que a IA marcou este momento</div>
          <div className="mt-1 text-base font-bold">{TITLE[reason] ?? "Momento detectado"}</div>
          <p className="mt-1 text-[13.5px] leading-normal text-text-2">{detail}</p>
        </div>
      </div>

      {note && (
        <p className="mt-3.5 rounded-xl bg-surface-2 px-3.5 py-2.5 text-[13px] leading-normal text-text-2">
          <b className="text-text">Pontuação {score}:</b> {note}
        </p>
      )}

      <div className="mt-4 border-t border-line pt-3.5">
        <div className="mb-2.5 text-[11.5px] font-bold uppercase tracking-[.08em] text-text-3">Atalhos</div>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-x-4 gap-y-2 text-[12.5px] text-text-2">
          {KEYS.map((k) => (
            <li key={k.k} className="flex items-center gap-2.5">
              <kbd className="min-w-[34px] rounded-md border border-b-2 border-line-2 bg-surface-3 px-[7px] py-px text-center font-mono text-[11.5px] text-text">{k.k}</kbd>
              {k.l}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
