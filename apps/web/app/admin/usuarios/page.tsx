import { usersWithBalance } from "@alx/admin";
import { getPool } from "@/lib/db";
import { JsonForm } from "../json-form";

export const dynamic = "force-dynamic";

export default async function Usuarios() {
  const rows = await usersWithBalance(getPool());
  return (
    <main>
      <h1>Usuários e créditos</h1>
      <table>
        <thead><tr><th>Usuário</th><th>Plano</th><th>Estado</th><th>Saldo</th><th>Monitores ativos</th><th>Ações</th></tr></thead>
        <tbody>
          {rows.map((u) => (
            <tr key={u.userId}>
              <td>{u.login}{u.role === "admin" ? " (admin)" : ""}<br /><small>{u.userId}</small></td>
              <td>{u.plan}</td><td>{u.status === "suspended" ? "Suspenso" : "Ativo"}</td><td>{u.balance}</td><td>{u.activeMonitors}</td>
              <td>
                <JsonForm endpoint="/api/admin/credits" submit="Ajustar créditos" hidden={{ userId: u.userId }} fields={[{ name: "amount", label: "Créditos (+/−)", type: "number" }, { name: "note", label: "Nota" }]} />
                <JsonForm endpoint="/api/admin/payments" submit="Registrar pagamento" hidden={{ userId: u.userId, currency: "BRL" }} fields={[{ name: "amountMinor", label: "Valor em centavos (BRL)", type: "number" }]} />
                <JsonForm endpoint="/api/admin/suspend" submit={u.status === "suspended" ? "Reativar" : "Suspender"} hidden={{ userId: u.userId, suspended: u.status !== "suspended" }} fields={[]} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
