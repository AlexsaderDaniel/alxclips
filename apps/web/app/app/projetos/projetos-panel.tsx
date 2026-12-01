"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Thumb } from "@/components/ui/thumb";
import { useToast } from "@/components/ui/toast";
import { ASPECT_OPTIONS } from "@/lib/export-format";
import { gradient, hueOf, mmss } from "@/lib/gradient";
import type { Aspect } from "@alx/project";
import { timeLeft } from "@/lib/time-left";
import { Mascot } from "@/components/ui/mascot";

type Project = {
  hasClip: boolean; assetId: string | null; id: string; title: string; updatedAt: number; channelLogin: string | null; reason: string | null; durationMs: number; state: "draft" | "exported";
  exportId: string | null; exportExpiresAt: number | null; cutExpiresAt: number | null; expired: boolean;
};
type Sort = "recentes" | "nome" | "situacao";

function when(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const hm = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return `hoje, ${hm}`;
  return d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "");
}

export function ProjetosPanel() {
  const [list, setList] = useState<Project[] | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("recentes");
  const [toDelete, setToDelete] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [creating, setCreating] = useState(false);
  const [picking, setPicking] = useState(false);
  const [aspect, setAspect] = useState<Aspect>("9:16");
  const toast = useToast();
  const router = useRouter();

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => (r.ok ? r.json() : []))
      .then(setList)
      .catch(() => setList([]));
  }, []);

  const removeProject = async () => {
    if (!toDelete) return;
    setDeleting(true);
    const r = await fetch(`/api/projects/${toDelete.id}`, { method: "DELETE" });
    setDeleting(false);
    if (!r.ok) return toast("Não foi possível excluir. Tente de novo.");
    setList((cur) => (cur ?? []).filter((p) => p.id !== toDelete.id));
    setToDelete(null);
    toast(toDelete.hasClip ? "Tirado de Projetos. O corte continua em Cortes." : "Projeto excluído");
  };

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const l = (list ?? []).filter((p) => !t || p.title.toLowerCase().includes(t) || (p.channelLogin ?? "").toLowerCase().includes(t));
    if (sort === "nome") return [...l].sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
    if (sort === "situacao") return [...l].sort((a, b) => a.state.localeCompare(b.state));
    return l;
  }, [list, q, sort]);

  /** "Criar projeto": projeto em branco, na proporção escolhida, aberto direto no editor (a mídia se importa lá; não precisa de um corte). */
  const createProject = async () => {
    setCreating(true);
    try {
      const r = await fetch("/api/projects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ aspect }) });
      const b = (await r.json().catch(() => ({}))) as { id?: string };
      if (!r.ok || !b.id) throw new Error();
      router.push(`/app/editor/${b.id}`);
    } catch {
      setCreating(false);
      toast("Não foi possível criar o projeto. Tente de novo.");
    }
  };

  return (
    <div className="mx-auto max-w-[1160px] px-10 pt-10">
      <button
        onClick={() => setPicking(true)} disabled={creating}
        className="group mb-9 flex h-[150px] w-full flex-col items-center justify-center gap-1.5 rounded-[22px] bg-[linear-gradient(120deg,#1d3fcf_0%,#2f5bff_45%,#5b8cff_100%)] text-white shadow-[0_10px_40px_-12px_rgba(47,91,255,0.6)] transition hover:brightness-110 active:translate-y-px disabled:cursor-wait disabled:opacity-80"
      >
        <span className="flex items-center gap-3.5 font-display text-[30px] font-extrabold tracking-[-0.02em]">
          <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0a0a0b]/85 text-white"><Plus size={26} strokeWidth={3} /></span>
          {creating ? "Criando…" : "Criar projeto"}
        </span>
        <span className="text-[14px] font-medium text-white/80">Abre o editor em branco: importe seus vídeos, áudios e imagens e edite do zero.</span>
      </button>

      <div className="mb-[26px] flex flex-wrap items-center gap-3.5">
        <h1 className="m-0 min-w-[180px] flex-1 font-display text-[32px] font-extrabold tracking-[-0.025em]">Projetos</h1>
        <input
          value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome ou canal" aria-label="Buscar projetos"
          className="w-[280px] rounded-xl border border-surface-4 bg-surface px-3.5 py-2.5 outline-none focus:border-accent"
        />
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Ordenar" className="rounded-xl border border-surface-4 bg-surface px-3 py-2.5 outline-none focus:border-accent">
          <option value="recentes">Mais recentes</option>
          <option value="nome">Nome (A–Z)</option>
          <option value="situacao">Situação</option>
        </select>
      </div>

      {list === null ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-[18px]" aria-busy>
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-[285px] animate-alx-shim rounded-2xl bg-[linear-gradient(90deg,#141416_0,#1c1c20_150px,#141416_300px)] bg-[length:600px_100%]" />)}
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-[18px]">
          {shown.map((p, i) => (
            <div key={p.id} className="group relative">
            <button
              onClick={() => setToDelete(p)} aria-label={`Excluir o projeto ${p.title}`} title={p.hasClip ? "Tirar da lista" : "Excluir projeto"}
              className="absolute right-2.5 top-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-bg/80 text-text-2 opacity-0 transition hover:bg-danger/20 hover:text-danger-text focus-visible:opacity-100 group-hover:opacity-100"
            >
              <Trash2 size={15} aria-hidden />
            </button>
            {/* corte vencido: não abre mais no editor, o clique baixa o vídeo exportado */}
            <Link
              href={p.expired ? `/api/exports/${p.exportId}/download` : `/app/editor/${p.id}`} prefetch={false}
              className="flex animate-alx-up flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left text-text transition hover:-translate-y-0.5 hover:border-accent hover:text-text"
            >
              <Thumb assetId={p.assetId} className="h-[210px]" gradient={gradient(hueOf(p.channelLogin ?? p.id), i * 11 + Math.round(p.durationMs / 1000))}>
                <span className={`absolute left-2.5 top-2.5 rounded-full px-[9px] py-[3px] text-[11.5px] font-bold text-[#1a1305] ${p.state === "exported" ? "bg-success/90" : "bg-warning/90"}`}>
                  {p.state === "exported" ? "Exportado" : "Rascunho"}
                </span>
                {p.durationMs > 0 && <span className="absolute bottom-2.5 right-2.5 rounded-[5px] bg-bg/80 px-1.5 py-px font-mono text-[11px]">{mmss(p.durationMs / 1000)}</span>}
              </Thumb>
              <div className="px-3.5 pb-3.5 pt-3">
                <div className="mb-[3px] truncate font-bold">{p.title}</div>
                <div className="truncate text-[12.5px] text-text-3">{p.channelLogin ? `@${p.channelLogin} · ` : ""}{when(p.updatedAt)}</div>
                {p.cutExpiresAt && <div className="truncate text-[12px] text-warning-text">{p.hasClip ? "Corte" : "Montagem"} {timeLeft(p.cutExpiresAt)}</div>}
                {p.expired && <div className="truncate text-[12px] font-semibold text-text-2">{p.hasClip ? "O corte" : "A montagem"} venceu: clique para baixar o exportado</div>}
              </div>
            </Link>
            {p.exportId && p.exportExpiresAt && (
              <a href={`/api/exports/${p.exportId}/download`} className="mt-1.5 block truncate text-[12.5px] font-semibold">Baixar exportado · {timeLeft(p.exportExpiresAt)}</a>
            )}
            </div>
          ))}
        </div>
      )}

      <Modal open={picking} onClose={() => !creating && setPicking(false)} title="Criar projeto" className="w-[520px] bg-[#18181b] p-[26px]">
        <div className="mb-1 font-display text-[22px] font-bold">Comece seu projeto</div>
        <p className="mb-4 text-text-2">Escolha a proporção do vídeo. Dá para mudar depois, no botão Resolução do editor.</p>
        <div className="grid grid-cols-4 gap-2.5" role="radiogroup" aria-label="Proporção">
          {ASPECT_OPTIONS.map((o) => {
            const [w, h] = o.v.split(":").map(Number) as [number, number];
            const k = 46 / Math.max(w, h);
            return (
              <button key={o.v} type="button" role="radio" aria-checked={aspect === o.v} onClick={() => setAspect(o.v)}
                className={`flex flex-col items-center gap-1 rounded-xl border-[1.5px] px-2 pb-3 pt-3.5 text-center transition ${aspect === o.v ? "border-accent bg-accent/10" : "border-line bg-surface hover:bg-surface-3"}`}>
                <span className="flex h-[52px] items-center justify-center"><span className="rounded-[4px] border-2 border-text-3" style={{ width: Math.round(w * k * 1.2), height: Math.round(h * k * 1.2) }} /></span>
                <b className="font-mono">{o.v}</b>
                <span className="text-[11.5px] font-semibold text-text-2">{o.label}</span>
                <span className="text-[11px] leading-tight text-text-3">{o.sub}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-[22px] flex justify-end gap-2.5">
          <Button variant="outline" className="rounded-xl px-[18px] py-[11px]" disabled={creating} onClick={() => setPicking(false)}>Cancelar</Button>
          <Button variant="primary" className="rounded-xl px-6 py-[11px] font-extrabold" disabled={creating} onClick={() => void createProject()}>{creating ? "Criando…" : "Criar projeto"}</Button>
        </div>
      </Modal>

      <Modal open={!!toDelete} onClose={() => !deleting && setToDelete(null)} title="Excluir projeto" className="w-[440px] bg-[#18181b] p-[26px]">
        <div className="mb-2 font-display text-[22px] font-bold">{toDelete?.hasClip ? "Tirar da lista de Projetos?" : "Excluir este projeto?"}</div>
        <p className="mb-[22px] text-text-2">
          {toDelete?.hasClip
            ? <>“{toDelete.title}” sai de Projetos, mas o corte continua em Cortes, com a edição salva. Se você editar de novo, ele volta para cá.</>
            : <>“{toDelete?.title}” some de Projetos e os arquivos que você enviou para ele são apagados. Não dá para desfazer.</>}
        </p>
        <div className="flex justify-end gap-2.5">
          <Button variant="outline" className="rounded-xl px-[18px] py-[11px]" disabled={deleting} onClick={() => setToDelete(null)}>Cancelar</Button>
          <Button variant={toDelete?.hasClip ? "primary" : "danger"} className="rounded-xl px-6 py-[11px] font-extrabold" disabled={deleting} onClick={() => void removeProject()}>
            {deleting ? "Aguarde…" : toDelete?.hasClip ? "Tirar da lista" : "Excluir de vez"}
          </Button>
        </div>
      </Modal>
      {list !== null && shown.length === 0 && (
        <div className="py-[70px] text-center text-text-2">
          {list.length === 0 ? (
            <><Mascot pose="dormindo" className="mx-auto mb-4 h-[120px] w-auto" />Seus projetos aparecem aqui quando você abrir um corte no editor e editar, ou criar um projeto. <Link href="/app/cortes">Ver cortes</Link></>
          ) : "Nenhum projeto com esse nome ou canal."}
        </div>
      )}
    </div>
  );
}
