/** Mercado Pago de mentira, em memória, para os testes das regras e das rotas. */
import { randomUUID } from "node:crypto";
import { MpError, type MpCharge, type MpClient, type MpSubscription } from "../src/mp";

type FakeSub = MpSubscription & { amountMinor: number; payerEmail: string; reason: string };

export function fakeMp() {
  const subs = new Map<string, FakeSub>();
  const charges = new Map<string, MpCharge[]>();
  const failures = new Map<keyof MpClient, { status: number; afterEffect: boolean }>();
  const calls: string[] = [];

  async function run<T>(method: keyof MpClient, arg: string, effect: () => T): Promise<T> {
    calls.push(`${method} ${arg}`.trim());
    const f = failures.get(method);
    if (f) {
      failures.delete(method);
      if (f.afterEffect) effect(); // valeu lá, mas a resposta se perdeu
      throw new MpError(f.status, `falha simulada em ${method}`);
    }
    return effect();
  }
  const sub = (id: string) => {
    const s = subs.get(id);
    if (!s) throw new MpError(404, "assinatura inexistente");
    return s;
  };
  const view = (s: FakeSub): MpSubscription => ({ id: s.id, status: s.status, externalReference: s.externalReference });

  const client: MpClient = {
    create: (i) =>
      run("create", i.reference, () => {
        const s: FakeSub = { id: randomUUID(), status: "authorized", externalReference: i.reference, amountMinor: i.amountMinor, payerEmail: i.payerEmail, reason: i.reason };
        subs.set(s.id, s);
        charges.set(s.id, []);
        return view(s);
      }),
    get: (id) => run("get", id, () => view(sub(id))),
    find: (reference) => run("find", reference, () => {
      const s = fake.unlisted ? undefined : [...subs.values()].find((x) => x.externalReference === reference);
      return s ? view(s) : null;
    }),
    cancel: (id) => run("cancel", id, () => void (sub(id).status = "cancelled")),
    setAmount: (id, amountMinor) => run("setAmount", id, () => void (sub(id).amountMinor = amountMinor)),
    charges: (id) => run("charges", id, () => (charges.get(id) ?? []).map((c) => ({ ...c }))),
    refund: (paymentId) => run("refund", paymentId, () => mark(paymentId, "refunded")),
    ping: () => run("ping", "", () => undefined),
  };

  /** Muda o status de uma cobrança que já existe. */
  function mark(paymentId: string, status: MpCharge["status"]) {
    const c = [...charges.values()].flat().find((x) => x.paymentId === paymentId);
    if (!c) throw new MpError(404, "pagamento inexistente");
    c.status = status;
  }

  const fake = Object.assign(client, {
    /** A busca ainda não enxerga o que foi criado. */
    unlisted: false,
    subs,
    calls,
    mark,
    /** Lança uma cobrança do valor atual da assinatura e devolve o id do pagamento. */
    charge(id: string, status: MpCharge["status"], at: Date): string {
      const paymentId = randomUUID();
      charges.get(id)!.push({ paymentId, status, amountMinor: sub(id).amountMinor, at });
      return paymentId;
    },
    fail(method: keyof MpClient, status: number, o: { afterEffect?: boolean } = {}) {
      failures.set(method, { status, afterEffect: o.afterEffect ?? false });
    },
  });
  return fake;
}
