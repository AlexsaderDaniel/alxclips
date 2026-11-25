import { describe, expect, it } from "vitest";
import { assetFromUpload, deletedMedia, newMediaItems, takePick } from "../lib/editor-import";

const item_ = (id: string, name: string, type: string, extra: Record<string, unknown> = {}) => ({
  id, name, type, metadata: { duration: 12.5, width: 0, height: 0, fileSize: 1000, hasAudio: true, ...extra },
});

describe("newMediaItems (o que o editor ganhou de mídia desde a última vez)", () => {
  it("devolve só os itens que o projeto ainda não conhece, em áudio, vídeo ou imagem", () => {
    const items = [item_("a", "corte.mp4", "video"), item_("b", "musica.mp3", "audio"), item_("c", "logo.png", "image"), item_("d", "legenda.srt", "text")];
    const r = newMediaItems(items, new Set(["a"]));
    expect(r.map((x) => x.id)).toEqual(["b", "c"]);
    expect(r[0]).toMatchObject({ name: "musica.mp3", type: "audio", fileSize: 1000, duration: 12.5 });
  });

  it("lista vazia, sem metadados ou sem id não quebra", () => {
    expect(newMediaItems([], new Set())).toEqual([]);
    expect(newMediaItems([{ id: "x", name: "n", type: "audio" }], new Set())).toMatchObject([{ id: "x", fileSize: 0, duration: 0 }]);
    expect(newMediaItems([{ name: "n", type: "audio" } as never], new Set())).toEqual([]);
  });
});

describe("takePick (acha o arquivo que a pessoa escolheu para aquele item)", () => {
  const f = (name: string, size: number) => ({ name, size });

  it("casa pelo nome e pelo tamanho e tira o arquivo da lista (um arquivo serve a um item só)", () => {
    const picks = [f("a.mp3", 10), f("a.mp3", 20)];
    const it20 = newMediaItems([item_("1", "a.mp3", "audio", { fileSize: 20 })], new Set())[0]!;
    expect(takePick(picks, it20)).toEqual(f("a.mp3", 20));
    expect(picks).toEqual([f("a.mp3", 10)]);
  });

  it("não casa um arquivo de outro tipo: a miniatura JPEG de um vídeo (mesmo nome) nunca é enviada no lugar do vídeo", () => {
    const thumb = { name: "clipe", size: 2874, type: "image/jpeg" };
    const video = { name: "clipe", size: 49_000_000, type: "video/mp4" };
    const picks = [thumb, video];
    const item = newMediaItems([item_("v1", "clipe", "video", { fileSize: 0 })], new Set())[0]!;
    expect(takePick(picks, item)).toBe(video);
    expect(picks).toEqual([thumb]);
    expect(takePick([thumb], item)).toBeUndefined();
  });

  it("sem tamanho no item, casa só pelo nome; sem arquivo correspondente, devolve undefined", () => {
    const picks = [f("b.wav", 5)];
    const noSize = newMediaItems([item_("1", "b.wav", "audio", { fileSize: 0 })], new Set())[0]!;
    expect(takePick(picks, noSize)).toEqual(f("b.wav", 5));
    expect(takePick([f("outro.wav", 5)], noSize)).toBeUndefined();
    expect(takePick([f("b.wav", 99)], newMediaItems([item_("2", "b.wav", "audio", { fileSize: 7 })], new Set())[0]!)).toBeUndefined();
  });
});

describe("assetFromUpload (o asset que entra no JSON do projeto)", () => {
  it("monta o asset de upload com a chave do servidor, duração em ms e quem criou", () => {
    const it = newMediaItems([item_("id-1", "musica.mp3", "audio", { duration: 31.2345 })], new Set())[0]!;
    expect(assetFromUpload(it, "uploads/u/musica-id-1.mp3")).toEqual({
      id: "id-1", kind: "audio", origin: "upload", storageKey: "uploads/u/musica-id-1.mp3", durationMs: 31_235, hasAudio: true,
      createdBy: { kind: "user", actor: "user" },
    });
  });

  it("vídeo leva largura, altura e hasAudio do arquivo; imagem não tem áudio", () => {
    const v = newMediaItems([item_("v", "b.mp4", "video", { width: 1920, height: 1080, hasAudio: false })], new Set())[0]!;
    expect(assetFromUpload(v, "k")).toMatchObject({ kind: "video", width: 1920, height: 1080, hasAudio: false });
    const i = newMediaItems([item_("i", "l.png", "image", { width: 64, height: 64 })], new Set())[0]!;
    const a = assetFromUpload(i, "k");
    expect(a.hasAudio).toBe(false);
    expect(a.durationMs).toBeUndefined();
  });
});

describe("deletedMedia (mídia que a pessoa excluiu da biblioteca do editor)", () => {
  it("devolve o que estava na biblioteca e já não está, desde que nenhum clipe use", () => {
    const prev = new Set(["a", "b", "c"]);
    expect(deletedMedia(prev, [{ id: "a" }], [{ mediaId: "a" }]).sort()).toEqual(["b", "c"]);
    expect(deletedMedia(prev, [{ id: "a" }], [{ mediaId: "c" }])).toEqual(["b"]); // c ainda tem clipe: fica
  });

  it("não inventa exclusões: primeira leitura, nada mudou ou itens sem id", () => {
    expect(deletedMedia(new Set(), [{ id: "a" }], [])).toEqual([]);
    expect(deletedMedia(new Set(["a"]), [{ id: "a" }], [])).toEqual([]);
    expect(deletedMedia(new Set(["a"]), [{}], [])).toEqual(["a"]);
  });
});
