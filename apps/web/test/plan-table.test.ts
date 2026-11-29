import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb } from "@alx/db/testing";
import { PlanCards } from "../components/plan-cards";
import { PLAN_TABLE, TRIAL } from "../lib/plan-table";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

describe("tabela de planos das telas", () => {
  it("é igual à do banco (o que o servidor aplica)", async () => {
    const rows = (
      await pool.query(
        `SELECT id, name, price_minor AS "priceMinor", max_concurrent_monitors AS channels, max_recording AS recording,
                included_monitor_minutes / 60 AS hours, cycle_credits AS credits, storage_gb AS "storageGb", max_fps AS "maxFps", NOT active AS soon
         FROM plans WHERE kind <> 'legacy' ORDER BY price_minor`,
      )
    ).rows;
    const { id: _id, name: _name, priceMinor: _price, soon: _soon, ...trial } = rows[0];
    expect(rows.slice(1)).toEqual(PLAN_TABLE);
    expect(trial).toEqual({ channels: TRIAL.channels, recording: 1, hours: TRIAL.hours, credits: TRIAL.credits, storageGb: TRIAL.storageGb, maxFps: TRIAL.maxFps });
  });

  it("mostra os preços e marca o Business como em breve", () => {
    const html = renderToStaticMarkup(createElement(PlanCards, { current: "pro" }));
    for (const t of ["29,90", "69,90", "119,90", "199,90", "849,90", "Em breve", "Seu plano"]) expect(html).toContain(t);
    expect(html).not.toContain("23,90"); // a promoção entra junto com o pagamento
  });
});
