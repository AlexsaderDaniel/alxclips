"use client";

import { useState } from "react";
import { useMe } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/controls";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { MOCK_PLANS, planPrice, type MockPlan } from "@/lib/mock/plans";

const N = (n: number) => n.toLocaleString("pt-BR");
const money = (n: number) => `R$ ${N(n)}`;

function features(p: MockPlan): string[] {
  return [
    `${N(p.cred)} créditos por mês`,
    p.mon > 1 ? `${p.mon} monitores ao mesmo tempo` : "1 monitor por vez",
    `${N(p.hrs)} h monitoradas por mês`,
    `${p.gb} GB de armazenamento`,
    `Exportação em ${p.res}${p.wm ? ", com marca d’água" : ""}`,
    p.edit,
    ...(p.seats > 1 ? [`${p.seats} assentos`] : []),
    `Suporte: ${p.sup.toLowerCase()}`,
  ];
}

const ROWS: [string, (p: MockPlan) => string | number][] = [
  ["Créditos por mês", (p) => N(p.cred)], ["Monitores simultâneos", (p) => p.mon], ["Horas monitoradas por mês", (p) => `${N(p.hrs)} h`],
  ["Armazenamento", (p) => `${p.gb} GB`], ["Qualidade da exportação", (p) => p.res], ["Marca d’água", (p) => (p.wm ? "Sim" : "Não")],
  ["Buffer da live", (p) => p.buf], ["Histórico de versões", (p) => p.hist], ["Editor", (p) => p.edit], ["Assentos", (p) => p.seats], ["Suporte", (p) => p.sup],
];

/** Tela Planos. Os valores e a troca de plano são SIMULADOS (não existe cobrança no beta fechado). */
export function PlanosPanel() {
  const toast = useToast();
  const { me } = useMe();
  const [annual, setAnnual] = useState(false);
  const [current, setCurrent] = useState<string | null>(null); // simulado; null = plano beta real
  const [next, setNext] = useState<string | null>(null);
  const [target, setTarget] = useState<MockPlan | null>(null);

  const ci = MOCK_PLANS.findIndex((p) => p.id === current);
  const cur = ci >= 0 ? MOCK_PLANS[ci]! : null;
  const isUp = (p: MockPlan) => !cur || MOCK_PLANS.indexOf(p) > ci;

  function confirm() {
    if (!target) return;
    const t = target;
    setTarget(null);
    if (isUp(t)) {
      setCurrent(t.id);
      setNext(null);
      toast(`Você agora está no plano ${t.name} (simulado, nada foi cobrado)`);
    } else {
      setNext(t.id);
      toast(`Mudança para ${t.name} agendada (simulado)`, () => setNext(null));
    }
  }

  const nx = MOCK_PLANS.find((p) => p.id === next);
  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-6 px-10 pt-10">
      <div className="flex flex-wrap items-end gap-5">
        <div className="min-w-[280px] flex-1">
          <h1 className="mb-1.5 font-display text-4xl font-extrabold tracking-[-0.025em]">Planos</h1>
          <div className="text-text-2">Mais créditos, mais monitores, mais horas. Troque quando quiser.</div>
        </div>
        <Segmented neutral label="Cobrança" value={annual ? "anual" : "mensal"} onChange={(v) => setAnnual(v === "anual")} options={[{ value: "mensal", label: "Mensal" }, { value: "anual", label: "Anual · −20%" }]} />
      </div>

      {!cur && (
        <div className="rounded-xl border border-accent/35 bg-accent/10 px-4 py-3 text-[#b8c8ff]">
          Você está no plano <b>{me?.plan.name ?? "Beta fechado"}</b>. Os valores abaixo são fictícios e a troca de plano é só uma simulação: nenhuma cobrança é feita e seu saldo real não muda.
        </div>
      )}
      {nx && (
        <div className="flex items-center gap-3.5 rounded-xl border border-accent/35 bg-accent/10 px-4 py-3 text-[#b8c8ff]">
          <span className="flex-1">Você muda para {nx.name} no fim do ciclo.</span>
          <button onClick={() => setNext(null)} className="rounded-lg px-[11px] py-[5px] font-bold hover:bg-accent/20">Cancelar mudança</button>
        </div>
      )}

      <div className="mt-1.5 grid grid-cols-[repeat(auto-fill,minmax(310px,1fr))] gap-[18px]">
        {MOCK_PLANS.map((p, i) => {
          const isCur = i === ci;
          const up = isUp(p);
          const sched = next === p.id;
          const pop = p.id === "pro" && !isCur;
          const badge = isCur ? "Seu plano" : pop ? "Mais popular" : "";
          const price = planPrice(p, annual);
          return (
            <div key={p.id} className={cn("relative flex animate-alx-up flex-col gap-[18px] rounded-[20px] border-[1.5px] px-[22px] pb-[22px] pt-6", isCur ? "border-accent bg-[#141a30]" : pop ? "border-line-2 bg-surface" : "border-line bg-surface")}>
              {badge && <span className={cn("absolute -top-[11px] left-[22px] rounded-full px-[11px] py-[3px] text-[11.5px] font-extrabold", isCur ? "bg-accent text-white" : "bg-text text-bg")}>{badge}</span>}
              <div>
                <div className="font-display text-2xl font-extrabold tracking-[-0.02em]">{p.name}</div>
                <div className="mt-0.5 text-[13.5px] text-text-3">{p.tag}</div>
              </div>
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-[44px] font-extrabold leading-none tracking-[-0.03em]">{money(price)}</span>
                  <span className="text-text-2">/mês</span>
                  {annual && p.price > 0 && <span className="text-sm text-text-3 line-through">{money(p.price)}</span>}
                </div>
                <div className="mt-1.5 text-[12.5px] text-text-3">{p.price === 0 ? "Sem cartão, para sempre" : annual ? `${money(price * 12)} cobrados por ano` : "Cobrança mensal"}</div>
              </div>
              <button
                disabled={isCur}
                onClick={() => (sched ? setNext(null) : setTarget(p))}
                className={cn("rounded-xl border-[1.5px] p-3 font-extrabold hover:brightness-110 disabled:cursor-default disabled:hover:brightness-100",
                  isCur ? "border-line-2 bg-surface-2 text-text-3" : sched ? "border-line-2 bg-surface-2 text-[#b8c8ff]" : up ? "border-accent bg-accent text-white" : "border-line-2 text-white")}
              >
                {isCur ? "Seu plano atual" : sched ? "Agendado · clique para cancelar" : up ? "Fazer upgrade" : `Mudar para ${p.name}`}
              </button>
              <ul className="flex flex-col gap-2.5 border-t border-line pt-4">
                {features(p).map((f) => (
                  <li key={f} className="flex gap-2.5 text-[13.5px] text-[#d6d8de]"><span className="font-extrabold text-accent-soft" aria-hidden>✓</span>{f}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="mt-2.5 overflow-hidden rounded-[20px] border border-line bg-surface">
        <div className="border-b border-line px-[22px] py-[18px] text-base font-bold">Compare os planos</div>
        <div role="table" aria-label="Comparação dos planos">
          <div role="row" className="grid grid-cols-[190px_repeat(6,minmax(0,1fr))] px-[22px] text-[13.5px] font-extrabold">
            <span role="columnheader" className="sr-only">Recurso</span>
            {MOCK_PLANS.map((p, i) => <span key={p.id} role="columnheader" className={cn("px-2 py-3 text-center", i === ci ? "bg-accent/10 text-accent-soft" : "")}>{p.name}</span>)}
          </div>
          {ROWS.map(([label, f]) => (
            <div key={label} role="row" className="grid grid-cols-[190px_repeat(6,minmax(0,1fr))] items-stretch border-t border-[#212126] px-[22px] text-[13px]">
              <span role="rowheader" className="py-3 text-text-2">{label}</span>
              {MOCK_PLANS.map((p, i) => <span key={p.id} role="cell" className={cn("px-2 py-3 text-center", i === ci && "bg-accent/10")}>{f(p)}</span>)}
            </div>
          ))}
        </div>
      </div>
      <div className="text-[12.5px] leading-[1.6] text-text-3">Valores fictícios, em R$. Créditos do plano renovam todo mês e não acumulam. Acima das horas do plano, cada hora monitorada custa 1 crédito. Plano anual tem 20% de desconto.</div>

      <Modal open={!!target} onClose={() => setTarget(null)} title="Trocar de plano" className="w-[460px] bg-[#18181b]">
        {target && (
          <>
            <div className="mb-1 font-display text-[23px] font-bold">{isUp(target) ? "Fazer upgrade para " : "Mudar para "}{target.name}</div>
            <div className="mb-[18px] flex items-baseline gap-2.5">
              <span className="font-display text-3xl font-extrabold">{money(planPrice(target, annual))}{target.price ? " /mês" : ""}</span>
              <span className="text-[13px] text-text-3">{target.price === 0 ? "Sem cobrança" : annual ? `Cobrança anual de ${money(planPrice(target, true) * 12)}` : "Cobrança mensal"} · pagamento simulado</span>
            </div>
            <ul className="mb-[22px] flex flex-col gap-2.5 rounded-[14px] bg-bg p-4">
              {(isUp(target)
                ? [`+${N(target.cred - (cur?.cred ?? 0))} créditos por mês no plano (simulado: seu saldo real não muda)`, `${target.mon} monitor(es), ${N(target.hrs)} h e ${target.gb} GB por mês`, "Vale já. A cobrança é proporcional aos dias restantes do ciclo."]
                : ["A mudança vale quando o ciclo atual termina.", `Até lá você mantém tudo do ${cur?.name} e seus créditos.`, ...(cur && target.mon < cur.mon ? [`Monitores acima de ${target.mon} serão pausados na troca.`] : [])]
              ).map((t) => <li key={t} className="flex gap-2.5 text-[13.5px] text-[#d6d8de]"><span className="font-extrabold text-accent-soft" aria-hidden>✓</span>{t}</li>)}
            </ul>
            <div className="flex justify-end gap-2.5">
              <Button variant="outline" className="rounded-xl px-[18px] py-[11px]" onClick={() => setTarget(null)}>Cancelar</Button>
              <Button variant="primary" className="rounded-xl px-6 py-[11px] font-extrabold" onClick={confirm}>{isUp(target) ? "Confirmar upgrade" : "Agendar mudança"}</Button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
