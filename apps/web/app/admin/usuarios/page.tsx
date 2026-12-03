import { formatBrl, microUsdToBrlMinor, usersWithBalance } from "@alx/admin";
import { ChevronDown } from "lucide-react";
import { AdminHead, AdminPage, Card, Chip, FX_NOTE } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { getPool } from "@/lib/db";
import { requirePageSession } from "@/lib/page-session";
import { PLAN_TABLE } from "@/lib/plan-table";
import { planWhen } from "@/lib/plan-when";
import { Flag } from "@/components/ui/flag";
import { countryName } from "@/lib/countries";
import { JsonForm } from "../json-form";
import { currentMonth, monthLabel } from "../month";

export const dynamic = "force-dynamic";

// os planos à venda vêm da mesma tabela das telas de Planos; "em breve" não pode ser dado
const PLAN_OPTIONS: [string, string][] = [
  ...PLAN_TABLE.filter((p) => !p.soon).map((p): [string, string] => [p.id, p.name]),
  ["equipe", "Equipe"], ["cancelar", "Cancelar assinatura"],
];

export default async function Usuarios({ searchParams }: { searchParams: Promise<{ mes?: string; q?: string }> }) {
  await requirePageSession("admin");
  const params = await searchParams;
  const month = currentMonth(params.mes);
  const q = params.q?.slice(0, 80) ?? "";
  const rows = await usersWithBalance(getPool(), { month, q });
  return (
    <AdminPage>
      <AdminHead kicker="Admin · Usuários" question="Quem precisa de créditos ou de ajuda, e quem custa mais do que paga?" note={`Custo, receita e margem de ${monthLabel(month)} · ${FX_NOTE}`} />
      <form method="get" role="search" className="flex flex-wrap items-center gap-2.5">
        {params.mes && <input type="hidden" name="mes" value={month} />}
        <input name="q" type="search" defaultValue={q} aria-label="Buscar usuário" placeholder="Buscar por nome, canal ou e-mail" className="w-[320px] rounded-[10px] border border-surface-4 bg-bg px-3 py-2 text-sm outline-none focus:border-accent" />
        <Button type="submit" size="sm" variant="secondary">Buscar</Button>
        <span className="text-[13px] text-text-3">{rows.length} {rows.length === 1 ? "pessoa" : "pessoas"}</span>
      </form>
      {rows.length === 0 && <Card className="py-10 text-center text-text-2">{q ? "Ninguém encontrado com essa busca." : "Nenhum usuário ainda."}</Card>}
      {rows.map((u) => (
        <Card key={u.userId} className="px-0! py-0!">
          {/* abre e fecha pelo próprio navegador; continua aberto depois de aplicar uma ação */}
          <details className="group">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 rounded-card px-[22px] py-5 hover:bg-white/[.03] [&::-webkit-details-marker]:hidden">
              <span className="block min-w-[200px] flex-1">
                <span className="flex items-center gap-2">{u.country && <Flag code={u.country} className="text-lg" />}<b className="text-base">{u.label}</b>{u.email && <span className="text-xs text-text-3">{u.email}</span>}{u.role === "admin" && <Chip tone="warn">admin</Chip>}{u.status === "suspended" ? <Chip tone="bad">Suspenso</Chip> : <Chip tone="good">Ativo</Chip>}</span>
                <span className="mt-0.5 block text-xs text-text-3">{u.country ? countryName(u.country) : "país não informado"} · Plano {u.plan}{planWhen(u)} · {u.activeMonitors} {u.activeMonitors === 1 ? "monitor ativo" : "monitores ativos"}{u.subscription && ` · Mercado Pago: ${u.subscription === "active" ? "assinatura ativa" : "pagamento em processamento"}`} · <span className="font-mono">{u.userId}</span></span>
                <span className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[13px] text-text-2">
                  <span>Custo (est.) <b className="text-text">{formatBrl(microUsdToBrlMinor(u.costMicroUsd))}</b></span>
                  <span>Receita <b className="text-text">{formatBrl(u.revenueMinor)}</b></span>
                  <Chip tone={u.marginMinor < 0 ? "bad" : u.marginMinor > 0 ? "good" : "neutral"}>Margem {formatBrl(u.marginMinor)}{u.marginMinor < 0 ? " · prejuízo" : ""}</Chip>
                </span>
              </span>
              <span className="block text-right"><span className="block font-display text-[30px] font-extrabold leading-none">{u.balance}</span><span className="block text-xs text-text-3">créditos</span></span>
              <span className="grid size-8 flex-none place-items-center rounded-full bg-white/5 text-text-2">
                <ChevronDown size={18} aria-hidden className="transition-transform group-open:rotate-180" />
              </span>
            </summary>
            <div className="mx-[22px] flex flex-col gap-3 border-t border-line pb-5 pt-4">
              <JsonForm endpoint="/api/admin/credits" submit="Ajustar créditos" hidden={{ userId: u.userId }} fields={[{ name: "amount", label: "Créditos (+/−)", type: "number" }, { name: "note", label: "Motivo do ajuste (a pessoa vê)", placeholder: "ex.: compensação" }]} />
              <JsonForm endpoint="/api/admin/payments" submit="Registrar pagamento" hidden={{ userId: u.userId, currency: "BRL" }} fields={[{ name: "amountMinor", label: "Valor", type: "brl", placeholder: "R$ 0,00" }]} />
              <JsonForm endpoint="/api/admin/plan" submit="Aplicar plano" hidden={{ userId: u.userId }} fields={[{ name: "planId", label: "Plano", type: "select", options: PLAN_OPTIONS }]} />
              <div className="flex flex-wrap items-center gap-2.5">
                <JsonForm endpoint="/api/admin/suspend" submit={u.status === "suspended" ? "Reativar" : "Suspender"} danger={u.status !== "suspended"} hidden={{ userId: u.userId, suspended: u.status !== "suspended" }} fields={[]} />
                <JsonForm endpoint="/api/admin/plan" submit="Retirar plano agora" danger hidden={{ userId: u.userId, planId: "retirar" }} fields={[]}
                  confirm={`Retirar o plano de ${u.label} agora? A pessoa deixa de monitorar, exportar e gerar voz. Se paga pelo Mercado Pago, a cobrança é cancelada, sem reembolso automático. Se o plano for pago, os arquivos são apagados em 3 dias.`} />
              </div>
              {u.adjustments.length > 0 && (
                <div className="border-t border-line pt-3">
                  <div className="mb-1.5 text-xs font-semibold text-text-2">Últimos ajustes de créditos</div>
                  <ul className="space-y-1 text-[13px]">
                    {u.adjustments.map((a) => (
                      <li key={a.id} className="flex gap-3">
                        <span className="flex-none text-text-3">{new Date(a.at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", "")}</span>
                        <b className={a.amount > 0 ? "w-14 flex-none text-right text-success-text" : "w-14 flex-none text-right text-danger-text"}>{a.amount > 0 ? "+" : "−"}{Math.abs(a.amount)}</b>
                        <span className="min-w-0 break-words text-text-2">{a.note}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </details>
        </Card>
      ))}
    </AdminPage>
  );
}
