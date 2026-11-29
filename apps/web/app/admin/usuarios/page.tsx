import { usersWithBalance } from "@alx/admin";
import { AdminHead, AdminPage, Card, Chip } from "@/components/admin/ui";
import { getPool } from "@/lib/db";
import { JsonForm } from "../json-form";

export const dynamic = "force-dynamic";

const PLAN_OPTIONS: [string, string][] = [
  ["starter", "Starter"], ["pro", "Pro"], ["editor", "Editor"], ["studio", "Studio"],
  ["beta", "Beta (conta antiga)"], ["equipe", "Equipe"], ["cancelar", "Cancelar assinatura"],
];

export default async function Usuarios() {
  const rows = await usersWithBalance(getPool());
  return (
    <AdminPage>
      <AdminHead kicker="Admin · Usuários e créditos" question="Quem precisa de créditos ou de ajuda?" note="Cada ajuste vira um lançamento no extrato da pessoa e fica registrado." />
      {rows.length === 0 && <Card className="py-10 text-center text-text-2">Nenhum usuário ainda.</Card>}
      {rows.map((u) => (
        <Card key={u.userId} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[200px] flex-1">
              <div className="flex items-center gap-2"><b className="text-base">{u.label}</b>{u.email && <span className="text-xs text-text-3">{u.email}</span>}{u.role === "admin" && <Chip tone="warn">admin</Chip>}{u.status === "suspended" ? <Chip tone="bad">Suspenso</Chip> : <Chip tone="good">Ativo</Chip>}</div>
              <div className="mt-0.5 text-xs text-text-3">Plano {u.plan}{u.planEndsAt && ` (até ${new Date(u.planEndsAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })})`} · {u.activeMonitors} {u.activeMonitors === 1 ? "monitor ativo" : "monitores ativos"} · <span className="font-mono">{u.userId}</span></div>
            </div>
            <div className="text-right"><div className="font-display text-[30px] font-extrabold leading-none">{u.balance}</div><div className="text-xs text-text-3">créditos</div></div>
          </div>
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            <JsonForm endpoint="/api/admin/credits" submit="Ajustar créditos" hidden={{ userId: u.userId }} fields={[{ name: "amount", label: "Créditos (+/−)", type: "number" }, { name: "note", label: "Nota" }]} />
            <JsonForm endpoint="/api/admin/payments" submit="Registrar pagamento" hidden={{ userId: u.userId, currency: "BRL" }} fields={[{ name: "amountMinor", label: "Valor em centavos (BRL)", type: "number" }]} />
            <JsonForm endpoint="/api/admin/plan" submit="Aplicar plano" hidden={{ userId: u.userId }} fields={[{ name: "planId", label: "Plano", type: "select", options: PLAN_OPTIONS }]} />
            <JsonForm endpoint="/api/admin/suspend" submit={u.status === "suspended" ? "Reativar" : "Suspender"} danger={u.status !== "suspended"} hidden={{ userId: u.userId, suspended: u.status !== "suspended" }} fields={[]} />
          </div>
        </Card>
      ))}
    </AdminPage>
  );
}
