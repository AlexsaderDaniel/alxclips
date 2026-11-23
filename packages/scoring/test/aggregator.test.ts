import { describe, expect, it } from "vitest";
import { ChatAggregator } from "../src/aggregator";
import type { ChatEvent } from "../src/types";

const ev = (ts: number, chatterId: string, text = "oi", emoteCount = 0): ChatEvent => ({ ts, chatterId, text, emoteCount });

describe("ChatAggregator", () => {
  it("fecha a janela 0 quando chega um evento da janela seguinte", () => {
    const a = new ChatAggregator();
    expect(a.push(ev(0, "u1"))).toEqual([]);
    expect(a.push(ev(1000, "u2"))).toEqual([]);
    expect(a.push(ev(2000, "u3"))).toEqual([]);
    expect(a.push(ev(3000, "u1"))).toEqual([]);
    expect(a.push(ev(4999, "u2"))).toEqual([]);
    const closed = a.push(ev(5000, "u1"));
    expect(closed).toEqual([
      { windowStart: 0, windowMs: 5000, msgs: 5, uniqueChatters: 3, emoteMsgs: 0, laughMsgs: 0 },
    ]);
  });

  it("emite janelas vazias para as lacunas sem mensagem", () => {
    const a = new ChatAggregator();
    a.push(ev(0, "u1"));
    const closed = a.push(ev(17_000, "u1"));
    expect(closed.map((w) => [w.windowStart, w.msgs])).toEqual([
      [0, 1],
      [5000, 0],
      [10_000, 0],
    ]);
    expect(closed[1]).toMatchObject({ uniqueChatters: 0, emoteMsgs: 0, laughMsgs: 0 });
  });

  it("conta emotes e risadas por mensagem", () => {
    const a = new ChatAggregator();
    a.push(ev(0, "u1", "kkkkk"));
    a.push(ev(100, "u2", "olha isso", 2));
    a.push(ev(200, "u3", "KEKW", 1));
    a.push(ev(300, "u4", "normal"));
    const [w] = a.push(ev(5000, "u1"));
    expect(w).toMatchObject({ msgs: 4, emoteMsgs: 2, laughMsgs: 2, uniqueChatters: 4 });
  });

  it("flush só fecha janelas cujo fim já passou", () => {
    const a = new ChatAggregator();
    a.push(ev(5000, "u1"));
    expect(a.flush(9999)).toEqual([]);
    const closed = a.flush(10_000);
    expect(closed.map((w) => [w.windowStart, w.msgs])).toEqual([[5000, 1]]);
  });

  it("flush também emite as janelas vazias até 'now'", () => {
    const a = new ChatAggregator();
    a.push(ev(0, "u1"));
    const closed = a.flush(15_000);
    expect(closed.map((w) => [w.windowStart, w.msgs])).toEqual([
      [0, 1],
      [5000, 0],
      [10_000, 0],
    ]);
  });

  it("ignora evento de janela já fechada e conta em 'dropped'", () => {
    const a = new ChatAggregator();
    a.push(ev(6000, "u1"));
    expect(a.push(ev(1000, "u2"))).toEqual([]);
    expect(a.dropped).toBe(1);
    const [w] = a.flush(20_000);
    expect(w).toMatchObject({ windowStart: 5000, msgs: 1 });
  });

  it("drain fecha a janela parcial com mensagens e depois não devolve mais nada", () => {
    const a = new ChatAggregator();
    a.push(ev(5000, "u1"));
    a.push(ev(6000, "u2"));
    expect(a.drain()).toEqual([
      { windowStart: 5000, windowMs: 5000, msgs: 2, uniqueChatters: 2, emoteMsgs: 0, laughMsgs: 0 },
    ]);
    expect(a.drain()).toEqual([]);
  });

  it("drain sem mensagens na janela corrente não devolve nada", () => {
    const a = new ChatAggregator();
    expect(a.drain()).toEqual([]);
    a.push(ev(0, "u1"));
    a.flush(5000);
    expect(a.drain()).toEqual([]);
  });

  it("aceita janelas de outro tamanho", () => {
    const a = new ChatAggregator(1000);
    a.push(ev(0, "u1"));
    const closed = a.push(ev(2500, "u1"));
    expect(closed.map((w) => [w.windowStart, w.windowMs, w.msgs])).toEqual([
      [0, 1000, 1],
      [1000, 1000, 0],
    ]);
  });

  it("não quebra com texto vazio, enorme ou com emoji", () => {
    const a = new ChatAggregator();
    expect(() => {
      a.push(ev(0, "u1", ""));
      a.push(ev(1, "u2", "x".repeat(50_000)));
      a.push(ev(2, "u3", "😀😂🤣"));
    }).not.toThrow();
    const [w] = a.flush(5000);
    expect(w).toMatchObject({ msgs: 3, laughMsgs: 1 });
  });
});
