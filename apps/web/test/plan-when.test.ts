import { describe, expect, it } from "vitest";
import { planWhen } from "../lib/plan-when";

const NOW = new Date("2026-12-01T12:00:00Z");
const at = (iso: string) => planWhen({ plan: "teste", planStartedAt: "2026-11-28T00:00:00Z", planEndsAt: iso, subscription: null }, NOW);

describe("quanto falta do plano (admin)", () => {
  it("teste em andamento diz quanto falta, em dias ou horas", () => {
    expect(at("2026-12-04T12:00:00Z")).toBe(" · faltam 3 dias (até 04/12)");
    expect(at("2026-12-02T13:00:00Z")).toBe(" · faltam 2 dias (até 02/12)");
    expect(at("2026-12-02T12:00:00Z")).toBe(" · falta 1 dia (até 02/12)");
    expect(at("2026-12-01T17:00:00Z")).toBe(" · faltam 5 h (até 01/12)");
    expect(at("2026-12-01T12:20:00Z")).toBe(" · falta menos de 1 h (até 01/12)");
  });

  it("encerrado, sem começar, sem fim e assinatura ativa", () => {
    expect(at("2026-11-29T12:00:00Z")).toBe(" · encerrado em 29/11");
    expect(planWhen({ plan: "teste", planStartedAt: null, planEndsAt: "2026-11-29T00:00:00Z", subscription: null }, NOW)).toBe(" · teste não começou (falta conectar a Twitch)");
    expect(planWhen({ plan: "equipe", planStartedAt: null, planEndsAt: null, subscription: null }, NOW)).toBe("");
    expect(planWhen({ plan: "pro", planStartedAt: "2026-11-28T00:00:00Z", planEndsAt: "2026-12-31T00:00:00Z", subscription: "active" }, NOW)).toBe("");
  });
});
