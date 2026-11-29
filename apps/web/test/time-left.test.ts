import { describe, expect, it } from "vitest";
import { timeLeft } from "../lib/time-left";

describe("quanto falta para o arquivo sumir", () => {
  const now = 1_000_000_000_000;
  const min = 60_000;
  it.each([
    [7 * 24 * 60 * min, "some em 7 dias"],
    [25 * 60 * min, "some em 25 h"],
    [90 * min, "some em 1 h"],
    [20 * min, "some em 20 min"],
    [10_000, "some em 1 min"],
    [-1, "saindo agora"],
  ])("%i ms => %s", (ms, text) => expect(timeLeft(now + ms, now)).toBe(text));
});
