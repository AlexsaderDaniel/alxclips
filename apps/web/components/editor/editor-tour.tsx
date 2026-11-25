"use client";

import { useEffect, useState } from "react";
import { highlight } from "@/lib/editor-ux";

const KEY = "alx-editor-tour-v1";

/** Passos: área do editor (seletor dentro do iframe) ou o botão Exportar da página (`host`). */
export const TOUR_STEPS: { title: string; text: string; target: { frame: string } | { host: string } }[] = [
  { title: "Abas de ferramentas", text: "Aqui ficam Mídia, Áudio, Texto, Efeitos e Transições. Clique numa aba para abrir. As abas menos usadas ficam atrás do botão ⋯.", target: { frame: ".editor-rail" } },
  { title: "Prévia do vídeo", text: "Veja o corte aqui. A barra de espaço toca e pausa; as setas andam quadro a quadro.", target: { frame: ".editor-stage" } },
  { title: "Linha do tempo", text: "Arraste os clipes para mudar de lugar. Para cortar, ponha a posição atual onde quer e aperte S (dividir); Del exclui o que está selecionado.", target: { frame: "#editor-panel-timeline" } },
  { title: "Detalhes e ajustes", text: "Clique num clipe para mudar tamanho, cor, volume e velocidade. Sem nada selecionado, este painel mostra os detalhes do projeto.", target: { frame: "#editor-panel-inspector" } },
  { title: "Exportar", text: "Quando terminar, clique em Exportar para gerar o MP4. Suas edições são salvas sozinhas.", target: { host: "alx-export-btn" } },
];

const HOST_HI = ["ring-4", "ring-accent/40"];

export function EditorTour({ getDoc, openRef }: { getDoc: () => Document | null; openRef: { current: (() => void) | null } }) {
  const [step, setStep] = useState<number | null>(null);

  useEffect(() => {
    openRef.current = () => setStep(0);
    try {
      if (!localStorage.getItem(KEY)) setStep(0);
    } catch {
      /* sem armazenamento: só abre pelo botão */
    }
    return () => {
      openRef.current = null;
    };
  }, [openRef]);

  useEffect(() => {
    const doc = getDoc();
    const t = step === null ? null : TOUR_STEPS[step]!.target;
    if (doc) highlight(doc, t && "frame" in t ? t.frame : null);
    const el = t && "host" in t ? document.getElementById(t.host) : null;
    el?.classList.add(...HOST_HI);
    return () => el?.classList.remove(...HOST_HI);
  }, [step, getDoc]);

  if (step === null) return null;
  const s = TOUR_STEPS[step]!;
  const last = step === TOUR_STEPS.length - 1;
  const close = () => {
    setStep(null);
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* tudo bem */
    }
  };
  return (
    <div role="dialog" aria-label="Como usar o editor" className="fixed bottom-6 right-6 z-50 w-[330px] rounded-2xl border border-line-2 bg-surface-2 p-4 shadow-2xl">
      <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-accent-soft">Passo {step + 1} de {TOUR_STEPS.length}</div>
      <div className="font-display text-[17px] font-bold">{s.title}</div>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-text-2">{s.text}</p>
      <div className="mt-4 flex items-center gap-2">
        <button onClick={close} className="rounded-lg px-2.5 py-1.5 text-[13px] font-semibold text-text-3 hover:text-text">Pular</button>
        <div className="flex-1" />
        {step > 0 && <button onClick={() => setStep(step - 1)} className="rounded-lg border border-line-2 px-3 py-1.5 text-[13px] font-semibold text-text-2 hover:bg-surface-3">Voltar</button>}
        <button onClick={() => (last ? close() : setStep(step + 1))} className="rounded-lg bg-accent px-3.5 py-1.5 text-[13px] font-extrabold text-white hover:bg-accent-hover">{last ? "Entendi" : "Próximo"}</button>
      </div>
    </div>
  );
}
