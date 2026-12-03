import { describe, expect, it } from "vitest";
import { TIME_STEP_MS, timeDue } from "../lib/playback";

describe("atualização do tempo na prévia do corte", () => {
  it("só atualiza a tela a cada TIME_STEP_MS, não a cada quadro", () => {
    expect(TIME_STEP_MS).toBeGreaterThanOrEqual(50); // no máximo ~20 vezes por segundo
    expect(timeDue(1000, 1000 + TIME_STEP_MS - 1)).toBe(false);
    expect(timeDue(1000, 1000 + TIME_STEP_MS)).toBe(true);
    // 144 quadros por segundo: em 1 s, no máximo 1000 / TIME_STEP_MS atualizações
    let last = 0;
    let updates = 0;
    for (let t = 0; t < 1000; t += 1000 / 144) {
      if (timeDue(last, t)) {
        last = t;
        updates++;
      }
    }
    expect(updates).toBeLessThanOrEqual(Math.ceil(1000 / TIME_STEP_MS) + 1);
    expect(updates).toBeGreaterThan(5);
  });

  it("depois de uma pausa longa, atualiza na hora", () => {
    expect(timeDue(0, 60_000)).toBe(true);
  });
});
