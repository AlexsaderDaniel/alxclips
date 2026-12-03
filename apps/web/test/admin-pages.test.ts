import { writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import Financeiro from "../app/admin/financeiro/page";
import Operacao from "../app/admin/operacao/page";
import Saude from "../app/admin/saude/page";
import Usuarios from "../app/admin/usuarios/page";

const db = vi.hoisted(() => ({ pool: null as unknown }));
vi.mock("../lib/db", () => ({ getPool: () => db.pool }));
// cada tela confere o admin sozinha; aqui a sessão é de admin, salvo no teste que a nega
const guard = vi.hoisted(() => ({ require: vi.fn(async (_role?: "admin") => ({})) }));
vi.mock("../lib/page-session", () => ({ requirePageSession: guard.require }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
  db.pool = pool;
  const u = await seedUser(pool);
  await pool.query("UPDATE users SET display_name = 'Pessoa Teste', email = 'pessoa@exemplo.test' WHERE id = $1", [u]);
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
  const m = (await pool.query("INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, error_message) VALUES ($1,'1','canal_quebrado','buffer',$2,'error','falhou 10 vezes seguidas') RETURNING id", [u, prof])).rows[0].id;
  await pool.query("INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state) VALUES ($1, now() - interval '12 min', now() - interval '10 min', now() - interval '11 min', 0.5, 'chat_spike', 'buffer', 'expired')", [m]);
  await pool.query("INSERT INTO cost_limits (scope, user_id, period, limit_micro_usd, action) VALUES ('user',$1,'day',1000000,'alert')", [u]);
  await pool.query("INSERT INTO audit_log (action, target_type, target_id, data) VALUES ('credits_adjust','user',$1,$2)", [u, JSON.stringify({ amount: 25, note: "compensação de teste" })]);
  await pool.query("INSERT INTO audit_log (action, target_type, target_id, data) VALUES ('cost_alert','cost_limit','x:day', $1)", [JSON.stringify({ scope: "user", period: "day", limitMicroUsd: 1_000_000, spentMicroUsd: 2_500_000, userId: u })]);
});
afterAll(async () => {
  await pool.end();
});

/** ADMIN_HTML=pasta grava o HTML para conferir o visual. */
const render = (name: string, el: React.ReactElement) => {
  const html = renderToStaticMarkup(el);
  if (process.env.ADMIN_HTML) writeFileSync(`${process.env.ADMIN_HTML}/${name}.html`, html);
  return html;
};

describe("telas unidas do admin", () => {
  it("cada tela confere o admin ela mesma (o layout sozinho não basta) e não lê nada sem ele", async () => {
    guard.require.mockClear();
    for (let i = 0; i < 4; i++) guard.require.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));
    const none = Promise.resolve({});
    const out = await Promise.allSettled([Financeiro({ searchParams: none }), Operacao(), Saude(), Usuarios({ searchParams: none })]);
    expect(out.map((r) => r.status)).toEqual(["rejected", "rejected", "rejected", "rejected"]);
    expect(guard.require.mock.calls).toEqual([["admin"], ["admin"], ["admin"], ["admin"]]);
  });

  it("Operação mostra o monitor com erro, o corte sem vídeo, o aviso de custo e o limite com botão de excluir", async () => {
    const html = render("operacao", await Operacao());
    for (const t of ["canal_quebrado", "falhou 10 vezes seguidas", "O trecho saiu do buffer", "Avisos de custo", "US$ 2,50", "Excluir", "Pessoa Teste"]) expect(html).toContain(t);
  });

  it("Saúde mostra cada serviço com o estado; o gravador desligado aparece como problema", async () => {
    const html = render("saude", await Saude());
    for (const t of ["Gravador das lives", "Banco de dados", "Armazenamento dos vídeos", "Cópia de segurança", "nenhuma live está sendo gravada", "precisam de atenção"]) expect(html).toContain(t);
  });

  it("cada pessoa começa recolhida: o resumo aparece e as ações abrem ao clicar", async () => {
    const html = render("usuarios", await Usuarios({ searchParams: Promise.resolve({}) }));
    expect(html).toMatch(/<details(?![^>]*\sopen)[^>]*>/);
    const [, summary = "", rest = ""] = html.match(/<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/) ?? [];
    for (const t of ["Pessoa Teste", "Margem R$ 0,00", "créditos", "lucide-chevron-down"]) expect(summary).toContain(t);
    expect(summary).not.toContain("▼");
    for (const t of ["Últimos ajustes", "+25", "compensação de teste", "a pessoa vê"]) expect(rest).toContain(t);
    for (const t of ["Ajustar créditos", "Registrar pagamento", "Aplicar plano", "Suspender", "Retirar plano agora"]) {
      expect(rest).toContain(t);
      expect(summary).not.toContain(t);
    }
  });

  it("Usuários mostra a bandeira e o país de quem informou", async () => {
    const page = async () => render("usuarios", await Usuarios({ searchParams: Promise.resolve({}) }));
    expect(await page()).toContain("país não informado");
    await pool.query("UPDATE users SET country = 'PT' WHERE display_name = 'Pessoa Teste'");
    const html = await page();
    for (const t of ['class="fi fi-pt', "Portugal"]) expect(html).toContain(t);
  });

  it("Suspender e Retirar plano agora ficam na mesma linha", async () => {
    const html = render("usuarios", await Usuarios({ searchParams: Promise.resolve({}) }));
    expect(html.split(">Suspender<")[1]?.split(">Retirar plano agora<")[0]).not.toContain("</div>");
  });

  it("Usuários mostra a margem, busca e os planos à venda (com o Business, sem o Beta antigo)", async () => {
    const html = render("usuarios", await Usuarios({ searchParams: Promise.resolve({}) }));
    for (const t of ["Pessoa Teste", "Margem R$ 0,00", 'type="search"', ">Starter<", ">Studio<", ">Equipe<"]) expect(html).toContain(t);
    expect(html).not.toContain("Beta (conta antiga)");
    expect(html).toContain(">Business<");
    expect(render("vazio", await Usuarios({ searchParams: Promise.resolve({ q: "ninguem" }) }))).toContain("Ninguém encontrado");
  });
});
