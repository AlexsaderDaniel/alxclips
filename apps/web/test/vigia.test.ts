import { describe, expect, it } from "vitest";
import type { HealthCheck, HealthState } from "../lib/health";
import { emptyState, runVigia, type Mail, type VigiaDeps, type VigiaState } from "../lib/vigia";

const check = (id: string, state: HealthState, detail = "detalhe"): HealthCheck => ({ id, label: id === "worker" ? "Gravador das lives" : id, state, detail });
// 30/11/2026 é uma segunda-feira; 08:00 em São Paulo, antes do resumo das 9h
const T = Date.parse("2026-11-30T11:00:00Z");
const MIN = 60_000;
const HOUR = 60 * MIN;

/** Um vigia com checagens, relógio, e-mail e sinal de mentira. */
function world(o: { noMail?: boolean } = {}) {
  const w = {
    checks: [check("worker", "ok")] as HealthCheck[],
    mails: [] as Mail[],
    pings: [] as boolean[],
    failSend: false,
    state: { ...emptyState(), week: "2026-11-30" } as VigiaState,
    now: T,
    async run(minutes = 5) {
      w.now += minutes * MIN;
      const deps: VigiaDeps = {
        checks: async () => w.checks,
        send: o.noMail ? null : async (m) => { if (w.failSend) throw new Error("resend"); w.mails.push(m); },
        ping: async (fail) => void w.pings.push(fail),
        report: async () => "# relatório",
        now: new Date(w.now),
      };
      w.state = await runVigia(w.state, deps);
    },
  };
  return w;
}
const down = [check("worker", "down", "O gravador não está ligado.")];

describe("quando avisar", () => {
  it("só depois de 2 conferências seguidas, um e-mail com o relatório anexado", async () => {
    const w = world();
    await w.run();
    w.checks = down;
    await w.run();
    expect(w.mails).toEqual([]);
    await w.run();
    expect(w.mails).toHaveLength(1);
    expect(w.mails[0]!.subject).toBe("ALXclips: problema em Gravador das lives");
    expect(w.mails[0]!.text).toContain("O gravador não está ligado.");
    expect(w.mails[0]!.text).toContain("desde 30/11 08:10");
    expect(w.mails[0]!.attachment).toEqual({ filename: "relatorio-20261130-0815.md", content: "# relatório" });
    await w.run();
    expect(w.mails).toHaveLength(1);
    expect(w.pings).toEqual([false, false, false, false]); // avisado por nós: o vigia de fora não precisa
  });

  it("um problema de uma conferência só não avisa", async () => {
    const w = world();
    for (const c of [down, [check("worker", "ok")], down, [check("worker", "ok")]]) {
      w.checks = c;
      await w.run();
    }
    expect(w.mails).toEqual([]);
  });

  it("junta o que quebrou junto e ignora o 'atenção' que não importa", async () => {
    const w = world();
    w.checks = [...down, check("disk", "warn"), check("realtime", "warn"), check("cert", "warn")];
    await w.run();
    await w.run();
    expect(w.mails).toHaveLength(1);
    expect(w.mails[0]!.subject).toBe("ALXclips: problema em Gravador das lives, disk, cert");
  });

  it("lembra a cada 12 horas enquanto durar", async () => {
    const w = world();
    w.checks = down;
    await w.run();
    await w.run();
    await w.run(12 * 60 - 1);
    expect(w.mails).toHaveLength(1);
    await w.run(1);
    expect(w.mails).toHaveLength(2);
    expect(w.mails[1]!.subject).toBe("ALXclips: ainda com problema em Gravador das lives");
    expect(w.mails[1]!.attachment).toBeUndefined();
  });

  it("avisa que voltou depois de 2 conferências boas, uma vez", async () => {
    const w = world();
    w.checks = down;
    await w.run();
    await w.run();
    w.checks = [check("worker", "ok")];
    await w.run();
    expect(w.mails).toHaveLength(1);
    await w.run();
    await w.run();
    expect(w.mails).toHaveLength(2);
    expect(w.mails[1]!.subject).toBe("ALXclips: voltou ao normal: Gravador das lives");
  });
});

describe("quando o e-mail não sai", () => {
  it("pede ao vigia de fora que avise e tenta de novo", async () => {
    const w = world();
    w.checks = down;
    w.failSend = true;
    await w.run();
    await w.run();
    expect(w.pings).toEqual([false, true]);
    w.failSend = false;
    await w.run();
    expect(w.mails).toHaveLength(1);
    expect(w.pings.at(-1)).toBe(false);
  });

  it("sem e-mail configurado, o sinal diz que há problema enquanto durar", async () => {
    const w = world({ noMail: true });
    w.checks = down;
    await w.run();
    await w.run();
    await w.run();
    w.checks = [check("worker", "ok")];
    await w.run();
    await w.run();
    expect(w.pings).toEqual([false, true, true, true, false]);
  });

  it("no máximo 10 e-mails por dia; o que passou do limite sai no dia seguinte", async () => {
    const w = world();
    for (let i = 0; i < 6; i++) {
      w.checks = down;
      await w.run(1);
      await w.run(1);
      w.checks = [check("worker", "ok")];
      await w.run(1);
      await w.run(1);
    }
    expect(w.mails).toHaveLength(10);
    w.checks = down;
    await w.run();
    await w.run();
    expect(w.pings.at(-1)).toBe(true);
    await w.run(24 * 60);
    expect(w.mails).toHaveLength(11);
  });
});

describe("resumo da semana", () => {
  it("segunda a partir das 9h de São Paulo, uma vez por semana", async () => {
    const w = world();
    w.state = emptyState();
    await w.run(30); // 08:30
    expect(w.mails).toEqual([]);
    await w.run(30); // 09:00
    await w.run();
    expect(w.mails).toHaveLength(1);
    expect(w.mails[0]!.subject).toBe("ALXclips: resumo da semana, tudo em ordem");
    await w.run(24 * 60); // terça
    expect(w.mails).toHaveLength(1);
    await w.run(6 * 24 * 60); // segunda seguinte
    expect(w.mails).toHaveLength(2);
  });

  it("não diz 'tudo em ordem' com um problema ainda por confirmar", async () => {
    const w = world();
    w.state = emptyState();
    w.checks = down;
    await w.run(120); // 10:00, primeira conferência ruim
    expect(w.mails).toEqual([]);
    w.checks = [check("worker", "ok")];
    await w.run();
    expect(w.mails.map((m) => m.subject)).toEqual(["ALXclips: resumo da semana, tudo em ordem"]);
  });

  it("com problema aberto, o resumo diz que há pendência", async () => {
    const w = world();
    w.state = emptyState();
    w.checks = down;
    await w.run(5);
    await w.run(5); // avisa o problema
    await w.run(60); // passa das 9h
    expect(w.mails.map((m) => m.subject)).toEqual(["ALXclips: problema em Gravador das lives", "ALXclips: resumo da semana, há problema em aberto"]);
    await w.run(HOUR / MIN);
    expect(w.mails).toHaveLength(2);
  });
});
