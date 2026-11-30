import { describe, expect, it, vi } from "vitest";
import { currentMonth, lastMonths, monthLabel, shiftMonth } from "../app/admin/month";

describe("mês do painel financeiro", () => {
  it("shiftMonth anda para frente e para trás, virando o ano", () => {
    expect(shiftMonth("2026-11", -1)).toBe("2026-10");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-11", -11)).toBe("2025-12");
    expect(shiftMonth("2026-11", 0)).toBe("2026-11");
  });

  it("lastMonths devolve os n meses até o informado, do mais novo ao mais antigo", () => {
    expect(lastMonths("2026-02", 4)).toEqual(["2026-02", "2026-01", "2025-12", "2025-11"]);
  });

  it("monthLabel escreve o mês por extenso em português", () => {
    expect(monthLabel("2026-11")).toBe("novembro de 2026");
    expect(monthLabel("2026-03")).toBe("março de 2026");
  });

  it("currentMonth continua aceitando só AAAA-MM válido", () => {
    expect(currentMonth("2026-05")).toBe("2026-05");
  });

  it("o mês corrente é o de Brasília: vira à meia-noite de lá, não às 21h", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T02:59:00Z")); // 30/11, 23:59
    expect([currentMonth(), currentMonth("2026-13")]).toEqual(["2026-11", "2026-11"]);
    vi.setSystemTime(new Date("2026-12-01T03:00:00Z")); // 01/12, 00:00
    expect(currentMonth()).toBe("2026-12");
    vi.useRealTimers();
  });
});
