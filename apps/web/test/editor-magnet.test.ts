import { describe, expect, it } from "vitest";
import { magnetMoves } from "../../../patches/alx-magnet";

const track = (type: string, clips: [string, number, number][]) => ({ type, clips: clips.map(([id, startTime, duration]) => ({ id, startTime, duration })) });

describe("trilha principal magnética", () => {
  it("clipe solto longe do início vai para 0:00", () => {
    expect(magnetMoves([track("video", [["a", 5, 3]])], "a")).toEqual([{ clipId: "a", startTime: 0 }]);
  });

  it("cada clipe cola no fim do anterior e os vãos se fecham", () => {
    const t = track("video", [["a", 0, 2], ["b", 4, 3], ["c", 10, 1]]);
    expect(magnetMoves([t], "b")).toEqual([{ clipId: "b", startTime: 2 }, { clipId: "c", startTime: 5 }]);
  });

  it("quem já está colado não se mexe e nunca cria sobreposição", () => {
    expect(magnetMoves([track("video", [["a", 0, 2], ["b", 2, 3]])], "a")).toEqual([]);
    expect(magnetMoves([track("video", [["a", 0, 4], ["b", 3, 3]])], "b")).toEqual([]); // já sobrepõe (transição): fica
  });

  it("só vale para a primeira trilha de vídeo", () => {
    const tracks = [track("video", [["a", 0, 2]]), track("audio", [["m", 7, 3]])];
    expect(magnetMoves(tracks, "m")).toEqual([]);
    expect(magnetMoves([track("audio", [["m", 7, 3]])], "m")).toEqual([]);
  });
});
