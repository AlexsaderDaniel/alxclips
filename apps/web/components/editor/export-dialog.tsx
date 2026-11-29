"use client";

import Link from "next/link";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { creditsFor } from "@alx/credits";
import { clipEndMs, type Project } from "@alx/project";
import { useMe } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { mmss } from "@/lib/gradient";
import { ASPECT_OPTIONS, formatSummary, QUALITY_OPTIONS, readQuality } from "@/lib/export-format";
import { Mascot } from "@/components/ui/mascot";

type Phase =
  | { k: "idle" }
  | { k: "confirm"; estimate: number }
  | { k: "nocredit"; estimate: number }
  | { k: "progress"; exportId: string; pct?: number }
  | { k: "done"; exportId: string; spent: number }
  | { k: "fail"; message: string };

export type ExportDialogHandle = { open: () => void };

const STEP = (pct = 0) => (pct < 30 ? "Preparando cenas…" : pct < 60 ? "Renderizando vídeo…" : pct < 85 ? "Gravando legendas…" : "Finalizando o MP4…");
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "corte";

function Icon({ tone, children }: { tone: "success" | "warning" | "danger"; children: React.ReactNode }) {
  const cls = { success: "bg-success/15 text-success-text", warning: "bg-warning/15 text-warning", danger: "bg-danger/15 text-[#ff8f8f]" }[tone];
  return <div className={cn("mb-3.5 flex h-[52px] w-[52px] items-center justify-center rounded-full text-2xl font-black", cls)} aria-hidden>{children}</div>;
}
const Title = ({ children }: { children: React.ReactNode }) => <div className="mb-1.5 font-display text-[23px] font-bold">{children}</div>;
const Actions = ({ children }: { children: React.ReactNode }) => <div className="flex justify-end gap-2.5">{children}</div>;

/** Janela de exportação com os estados do protótipo: confirmar, progresso, pronto, sem créditos e falha. */
export const ExportDialog = forwardRef<ExportDialogHandle, {
  projectId: string; name: string; getProject: () => Project; waitSaved: () => Promise<void>; balance: number | null; onSpent: () => void;
}>(function ExportDialog({ projectId, name, getProject, waitSaved, balance, onSpent }, ref) {
  const toast = useToast();
  const { me } = useMe();
  const legacy = !me || me.plan.kind === "legacy"; // contas antigas não pagam o dobro a 60 fps
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ k: "idle" });
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  useEffect(() => () => clearInterval(timer.current), []);

  const estimateNow = useCallback(() => {
    const ms = Math.max(0, ...getProject().tracks.flatMap((t) => t.clips.map(clipEndMs)));
    return { ms, credits: creditsFor("render", { seconds: ms / 1000, fps: legacy ? undefined : getProject().format.fps }) };
  }, [getProject, legacy]);

  useImperativeHandle(ref, () => ({
    open: () => {
      setOpen(true);
      setPhase((p) => {
        if (p.k === "progress" || p.k === "done") return p;
        const { credits } = estimateNow();
        return balance !== null && balance < credits ? { k: "nocredit", estimate: credits } : { k: "confirm", estimate: credits };
      });
    },
  }), [balance, estimateNow]);

  const close = () => {
    setOpen(false);
    setPhase((p) => (p.k === "progress" || p.k === "done" ? p : { k: "idle" }));
  };

  async function start(estimate: number) {
    await waitSaved(); // exporta a revisão que a pessoa está vendo
    const res = await fetch(`/api/projects/${projectId}/exports`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ aspect: getProject().format.aspect, quality: readQuality() }) });
    const body = await res.json().catch(() => ({}));
    if (res.status === 402) return setPhase({ k: "nocredit", estimate });
    if (!res.ok) return setPhase({ k: "fail", message: body.error ?? "Não foi possível exportar." });
    const exportId = body.exportId as string;
    setPhase({ k: "progress", exportId });
    clearInterval(timer.current);
    timer.current = setInterval(async () => {
      const r = await fetch(`/api/exports/${exportId}`);
      if (!r.ok) return;
      const s = (await r.json()) as { state: string; progress?: number };
      if (s.state === "done") {
        clearInterval(timer.current);
        setPhase({ k: "done", exportId, spent: body.estimateCredits ?? estimate });
        onSpent();
        toast("Exportação pronta. Abra Exportar para baixar.");
      } else if (s.state === "failed") {
        clearInterval(timer.current);
        setPhase({ k: "fail", message: "Algo deu errado no render. Devolvemos seus créditos." });
        onSpent();
      } else setPhase({ k: "progress", exportId, pct: s.progress });
    }, 1500);
  }

  const format = getProject().format;
  const aspect = format.aspect;
  const quality = open ? QUALITY_OPTIONS.find((q) => q.v === readQuality())?.label : undefined;
  const { ms } = open ? estimateNow() : { ms: 0 };

  return (
    <Modal open={open && phase.k !== "idle"} onClose={close} title="Exportar" className="w-[460px] bg-[#18181b] p-[26px]">
      {phase.k === "confirm" && (
        <>
          <Title>Exportar corte</Title>
          <div className="mb-2 mt-[18px] text-[12.5px] font-semibold text-text-2">Formato</div>
          <div className="mb-[18px] grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Formato">
            {ASPECT_OPTIONS.map((f) => {
              const on = f.v === aspect;
              return (
                <button key={f.v} role="radio" aria-checked={on} disabled={!on} title={on ? undefined : "O formato do projeto se troca no botão Formato do editor"}
                  className={cn("rounded-xl border-[1.5px] p-2.5 text-left disabled:cursor-not-allowed disabled:opacity-50", on ? "border-accent bg-accent/10" : "border-line bg-surface-2")}>
                  <div className="font-mono font-bold">{f.v}</div>
                  <div className="text-[11px] leading-tight text-text-3">{on ? f.sub : "Troque em Formato"}</div>
                </button>
              );
            })}
          </div>
          <div className="mb-3.5 flex justify-between rounded-xl bg-bg px-3.5 py-3 text-[13px] text-text-2"><span className="truncate pr-3">{name}</span><span className="font-mono">{mmss(ms / 1000)} · MP4</span></div>
          <div className="-mt-2 mb-3.5 px-1 text-[12px] text-text-3">{formatSummary(format)} · Qualidade {quality}. Troque no botão Formato do editor.</div>
          <div className="mb-[22px] flex items-center gap-2.5 rounded-xl border border-accent/30 bg-accent/10 px-3.5 py-3">
            <span className="flex-1">Esta exportação consome <b className="text-accent-soft">≈ {phase.estimate} {phase.estimate === 1 ? "crédito" : "créditos"}</b>.</span>
            <span className="text-[13px] text-text-2">Seu saldo: <b className="text-text">{balance ?? "…"}</b></span>
          </div>
          <Actions>
            <Button variant="outline" className="rounded-xl px-[18px] py-[11px]" onClick={close}>Cancelar</Button>
            <Button variant="primary" className="rounded-xl px-6 py-[11px] font-extrabold" onClick={() => void start(phase.estimate)}>Exportar</Button>
          </Actions>
        </>
      )}
      {phase.k === "progress" && (
        <>
          <Title>Exportando…</Title>
          <div className="mb-5 text-text-2" aria-live="polite">{STEP(phase.pct)}</div>
          <div className="h-2.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={phase.pct ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso da exportação">
            <div className="h-full rounded-full bg-accent transition-[width] duration-100 ease-linear" style={{ width: `${phase.pct ?? 4}%` }} />
          </div>
          <div className="mb-[22px] mt-2.5 flex justify-between text-[13px] text-text-3"><span>{phase.pct !== undefined ? `${phase.pct}%` : "Na fila…"}</span><span>Pode fechar: a exportação continua.</span></div>
          <Actions><Button variant="outline" className="rounded-xl px-[18px] py-[11px]" onClick={close}>Fechar</Button></Actions>
        </>
      )}
      {phase.k === "done" && (
        <>
          <Mascot pose="comemorando" className="mb-3 h-[110px] w-auto" />
          <Title>Pronto</Title>
          <div className="mb-1.5 text-text-2">{slug(name)}_{aspect.replace(":", "x")}.mp4</div>
          <div className="mb-[22px] text-[13px] text-text-3">{phase.spent} {phase.spent === 1 ? "crédito usado" : "créditos usados"}. Seu saldo: <b className="text-text">{balance ?? "…"}</b></div>
          <div className="-mt-4 mb-[22px] text-[13px] text-warning-text">Baixe em até 7 dias: depois disso o vídeo exportado é apagado.</div>
          <Actions>
            <Button variant="outline" className="rounded-xl px-[18px] py-[11px]" onClick={() => { setOpen(false); setPhase({ k: "idle" }); }}>Fechar</Button>
            <a href={`/api/exports/${phase.exportId}/download`} className="rounded-xl bg-success px-6 py-[11px] font-extrabold text-[#06210f] hover:bg-success-text hover:text-[#06210f]">Baixar MP4</a>
          </Actions>
        </>
      )}
      {phase.k === "nocredit" && (
        <>
          <Icon tone="warning">!</Icon>
          <Title>Créditos insuficientes</Title>
          <div className="mb-1.5 text-text-2">Esta exportação consome ≈ {phase.estimate} créditos. Seu saldo: <b className="text-warning">{balance ?? 0}</b>.</div>
          <div className="mb-[22px] text-[13px] text-text-3">Seu projeto fica salvo. Peça créditos ao administrador e exporte quando quiser.</div>
          <Actions>
            <Button variant="outline" className="rounded-xl px-[18px] py-[11px]" onClick={close}>Fechar</Button>
            <Link href="/app/creditos" className="rounded-xl bg-warning px-5 py-[11px] font-extrabold text-[#2a1d00] hover:brightness-110 hover:text-[#2a1d00]">Ver meus créditos</Link>
          </Actions>
        </>
      )}
      {phase.k === "fail" && (
        <>
          <Mascot pose="confuso" className="mb-3 h-[110px] w-auto" />
          <Title>A exportação falhou</Title>
          <div role="alert" className="mb-1.5 text-text-2">{phase.message}</div>
          <div className="mb-[22px] text-[13px] text-text-3">Seu saldo continua em {balance ?? "…"}. O projeto não foi alterado.</div>
          <Actions>
            <Button variant="outline" className="rounded-xl px-[18px] py-[11px]" onClick={() => { setOpen(false); setPhase({ k: "idle" }); }}>Fechar</Button>
            <Button variant="primary" className="rounded-xl px-6 py-[11px] font-extrabold" onClick={() => void start(estimateNow().credits)}>Tentar de novo</Button>
          </Actions>
        </>
      )}
    </Modal>
  );
});
