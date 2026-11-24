import { describe, expect, it } from "vitest";
import { detectionFromTypes } from "../lib/detection";

describe("detectionFromTypes", () => {
  it("só chat => chat; só volume => audio; os dois => both", () => {
    expect(detectionFromTypes(["chat_spike"])).toBe("chat");
    expect(detectionFromTypes(["hype"])).toBe("audio");
    expect(detectionFromTypes(["chat_spike", "hype"])).toBe("both");
  });

  it("tipos antigos (risada, grito) contam como chat/volume; lista vazia cai no chat", () => {
    expect(detectionFromTypes(["laughter"])).toBe("chat");
    expect(detectionFromTypes(["scream"])).toBe("audio");
    expect(detectionFromTypes([])).toBe("chat");
  });
});
