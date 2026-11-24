// Relatório do beta: as cinco métricas do PRD, custo por provedor e margem por cliente.
// Uso: pnpm report:costs [dias]   (padrão: 30 dias; lê o banco do .env)
import pg from "pg";
import { formatBrl, formatUsd, payablesByProvider, phase1Metrics, usageByUser } from "../packages/admin/src/index";

const days = Number(process.argv[2] ?? 30);
if (!Number.isFinite(days) || days <= 0) throw new Error("uso: report-costs.ts [dias]");
const to = new Date();
const from = new Date(to.getTime() - days * 86_400_000);
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx" });

const m = await phase1Metrics(pool, { from, to });
const pct = (v: number | null) => (v === null ? "sem dados" : `${(v * 100).toFixed(0)}%`);
console.log(`Período: ${from.toISOString().slice(0, 10)} a ${to.toISOString().slice(0, 10)} (${days} dias)\n`);
console.log("Métricas da Fase 1");
console.log(`  Tempo até o primeiro corte: ${m.timeToFirstCutSec ? `p50 ${m.timeToFirstCutSec.p50.toFixed(0)} s, p90 ${m.timeToFirstCutSec.p90.toFixed(0)} s` : "sem dados"}`);
console.log(`  Taxa de aprovação:          ${pct(m.approvalRate)}  (meta da Fase 0: 50%)`);
console.log(`  Taxa de exportação:         ${pct(m.exportRate)}`);
console.log(`  Custo por hora monitorada:  ${m.costPerMonitoredHourMicroUsd === null ? "sem dados" : formatUsd(m.costPerMonitoredHourMicroUsd)}`);
console.log(`  Margem bruta (estimativa):  ${m.grossMarginMinor === null ? "sem dados" : formatBrl(m.grossMarginMinor)}`);

const month = to.toISOString().slice(0, 7);
console.log(`\nCusto por provedor em ${month}`);
for (const p of await payablesByProvider(pool, month, to)) console.log(`  ${p.provider}: gasto ${formatUsd(p.spentMicroUsd)}, previsão do mês ${formatUsd(p.forecastMicroUsd)}`);
console.log(`\nMargem por cliente em ${month} (prejuízo primeiro)`);
for (const u of await usageByUser(pool, month)) console.log(`  ${u.userId}: custo ${formatUsd(u.costMicroUsd)}, receita ${formatBrl(u.revenueMinor)}, margem ${formatBrl(u.marginMinor)}${u.negative ? "  <-- prejuízo" : ""}`);
await pool.end();
