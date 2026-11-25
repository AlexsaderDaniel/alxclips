"use client";

import { useEffect, useRef, useState } from "react";
import { AI_TOOLS, openAiTool, resultMessage } from "@/lib/editor-ai-tools";

/** Botão "Cortar com IA" do cabeçalho do editor: lista as ferramentas locais e abre a escolhida no inspetor. */
export function AiCutter({ getDoc, toast }: { getDoc: () => Document | null; toast: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  async function run(id: string) {
    const doc = getDoc();
    const tool = AI_TOOLS.find((t) => t.id === id);
    if (!doc || !tool || busy) return;
    setOpen(false);
    setBusy(true);
    try {
      const msg = resultMessage(await openAiTool(doc, tool));
      if (msg) toast(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center gap-1.5 rounded-[11px] border border-line-2 bg-surface-2 px-3.5 py-[8px] text-[13.5px] font-bold text-text hover:bg-surface-3">
        <span aria-hidden className="text-accent-soft">✦</span> Cortar com IA
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-[calc(100%+8px)] z-50 w-[340px] rounded-2xl border border-line-2 bg-surface-2 p-2 shadow-2xl">
          <div className="px-3 pb-1 pt-2 text-[12px] text-text-3">Ferramentas que rodam no seu computador, sem custo. O editor abre a escolhida no painel da direita.</div>
          {AI_TOOLS.map((t) => (
            <button key={t.id} role="menuitem" onClick={() => run(t.id)} className="block w-full rounded-xl px-3 py-2.5 text-left hover:bg-surface-3">
              <div className="text-[14px] font-bold text-text">{t.title}</div>
              <div className="mt-0.5 text-[12.5px] leading-snug text-text-2">{t.text}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
