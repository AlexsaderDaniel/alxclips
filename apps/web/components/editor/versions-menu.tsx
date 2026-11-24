"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/ui/toast";

type Version = { revision: number; createdAt: string; createdByKind: "ai" | "user" | "system" };
const KIND = { ai: { tag: "IA", label: "Versão da IA" }, user: { tag: "Você", label: "Salvo por você" }, system: { tag: "Sistema", label: "Versão do sistema" } };

function when(iso: string): string {
  const d = new Date(iso);
  const hm = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? `hoje, ${hm}` : `${d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "")}, ${hm}`;
}

/** Histórico de versões (uma por minuto de edição). Só a versão da IA pode ser restaurada, como no protótipo. */
export function VersionsMenu({ projectId, currentRevision }: { projectId: string; currentRevision: () => number }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Version[] | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setList(null);
    fetch(`/api/projects/${projectId}/versions`).then((r) => (r.ok ? r.json() : [])).then(setList).catch(() => setList([]));
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open, projectId]);

  async function restore(rev: number) {
    setBusy(true);
    const r = await fetch(`/api/projects/${projectId}/versions/${rev}/restore`, { method: "POST" });
    setBusy(false);
    if (!r.ok) return toast("Não foi possível restaurar essa versão.");
    window.location.reload(); // o editor recarrega já na versão restaurada
  }

  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="rounded-[10px] border border-line-2 px-[13px] py-2 text-[13.5px] font-semibold hover:bg-surface-3">Histórico de versões</button>
      {open && (
        <div className="absolute right-0 top-11 z-40 w-[340px] animate-alx-up rounded-[14px] border border-line-2 bg-surface-2 p-2 shadow-popover">
          {list === null && <div className="p-3 text-[13px] text-text-3">Carregando…</div>}
          {list?.length === 0 && <div className="p-3 text-[13px] text-text-3">Ainda não há versões salvas.</div>}
          {list?.map((v) => {
            const k = KIND[v.createdByKind];
            const current = v.revision === currentRevision();
            return (
              <div key={v.revision} className={cn("flex items-center gap-2.5 rounded-[10px] p-2.5", current && "bg-accent/10")}>
                <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-extrabold", v.createdByKind === "ai" ? "bg-white/15 text-[#d6d8de]" : "bg-accent/20 text-accent-soft")}>{k.tag}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-semibold">{k.label}{current ? " · atual" : ""}</div>
                  <div className="text-xs text-text-3">{when(v.createdAt)}</div>
                </div>
                {v.createdByKind === "ai" && !current && (
                  <button disabled={busy} onClick={() => void restore(v.revision)} className="rounded-[7px] px-2 py-1 text-[12.5px] font-bold text-accent-soft hover:bg-surface-3 disabled:opacity-50">Restaurar</button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
