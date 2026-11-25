import { describe, expect, it } from "vitest";
import { editorAccepts, mimeFromBytes, normalizeFile } from "../lib/media-sniff";

const b = (...v: (number | string)[]) => new Uint8Array(v.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])));
const pad = (a: Uint8Array, n = 32) => Uint8Array.from({ length: Math.max(n, a.length) }, (_, i) => a[i] ?? 0);

describe("mimeFromBytes (o formato pelo conteúdo, não pela extensão)", () => {
  it("áudio: MP3 com ID3 ou só com quadros, AAC ADTS, WAV, OGG e FLAC", () => {
    expect(mimeFromBytes(pad(b("ID3", 3, 0)))).toEqual({ mime: "audio/mpeg", ext: "mp3" });
    expect(mimeFromBytes(pad(b(0xff, 0xfb, 0x90, 0x00)))).toEqual({ mime: "audio/mpeg", ext: "mp3" });
    expect(mimeFromBytes(pad(b(0xff, 0xf1, 0x50, 0x80)))).toEqual({ mime: "audio/aac", ext: "aac" });
    expect(mimeFromBytes(pad(b("RIFF", 0, 0, 0, 0, "WAVE")))).toEqual({ mime: "audio/wav", ext: "wav" });
    expect(mimeFromBytes(pad(b("OggS")))).toEqual({ mime: "audio/ogg", ext: "ogg" });
    expect(mimeFromBytes(pad(b("fLaC")))).toEqual({ mime: "audio/flac", ext: "flac" });
  });

  it("vídeo: MP4/M4A, QuickTime e WebM/Matroska", () => {
    expect(mimeFromBytes(pad(b(0, 0, 0, 0x20, "ftypM4A ")))).toEqual({ mime: "video/mp4", ext: "m4a" });
    expect(mimeFromBytes(pad(b(0, 0, 0, 0x20, "ftypisom")))).toEqual({ mime: "video/mp4", ext: "mp4" });
    expect(mimeFromBytes(pad(b(0, 0, 0, 0x14, "ftypqt  ")))).toEqual({ mime: "video/quicktime", ext: "mov" });
    expect(mimeFromBytes(pad(b(0x1a, 0x45, 0xdf, 0xa3)))).toEqual({ mime: "video/webm", ext: "webm" });
  });

  it("imagem: JPEG, PNG, GIF e WebP", () => {
    expect(mimeFromBytes(pad(b(0xff, 0xd8, 0xff, 0xe0)))).toEqual({ mime: "image/jpeg", ext: "jpg" });
    expect(mimeFromBytes(pad(b(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a)))).toEqual({ mime: "image/png", ext: "png" });
    expect(mimeFromBytes(pad(b("GIF89a")))).toEqual({ mime: "image/gif", ext: "gif" });
    expect(mimeFromBytes(pad(b("RIFF", 0, 0, 0, 0, "WEBP")))).toEqual({ mime: "image/webp", ext: "webp" });
  });

  it("o que não reconhece (MPEG de verdade, texto, vazio) devolve null", () => {
    expect(mimeFromBytes(pad(b(0x00, 0x00, 0x01, 0xba)))).toBeNull(); // MPEG-PS: o editor não decodifica
    expect(mimeFromBytes(pad(b("hello world")))).toBeNull();
    expect(mimeFromBytes(new Uint8Array(0))).toBeNull();
  });
});

describe("editorAccepts (os tipos que o OpenReel aceita)", () => {
  it("aceita os tipos da lista dele e recusa o resto", () => {
    for (const t of ["audio/mpeg", "audio/wav", "video/mp4", "video/webm", "video/quicktime", "image/png"]) expect(editorAccepts(t), t).toBe(true);
    for (const t of ["video/mpeg", "", "application/octet-stream", "audio/x-m4a", "audio/mp4"]) expect(editorAccepts(t), t).toBe(false);
  });
});

describe("normalizeFile (entrega ao editor um arquivo com o tipo e a extensão certos)", () => {
  const mp3 = () => pad(b("ID3", 3, 0), 64);

  it("o caso do josefina.mpeg: é um MP3 com extensão .mpeg e tipo video/mpeg => vira audio/mpeg e .mp3", async () => {
    const out = await normalizeFile(new File([mp3()], "josefina.mpeg", { type: "video/mpeg" }));
    expect(out).toMatchObject({ ok: true });
    if (!out.ok) return;
    expect(out.file.name).toBe("josefina.mp3");
    expect(out.file.type).toBe("audio/mpeg");
    expect(out.file.size).toBe(64);
  });

  it("o arquivo novo é criado com o construtor de File informado (o do iframe do editor), não com o da página", async () => {
    class OtherRealmFile extends File {}
    const out = await normalizeFile(new File([mp3()], "josefina.mpeg", { type: "video/mpeg" }), OtherRealmFile);
    expect(out.ok && out.file).toBeInstanceOf(OtherRealmFile);
  });

  it("tipo vazio com conteúdo reconhecido também é corrigido; a extensão certa é mantida", async () => {
    const out = await normalizeFile(new File([pad(b("RIFF", 0, 0, 0, 0, "WAVE"))], "som.wav", { type: "" }));
    expect(out.ok && out.file.type).toBe("audio/wav");
    expect(out.ok && out.file.name).toBe("som.wav");
  });

  it("m4a (o Chrome diz audio/x-m4a) vira video/mp4 mantendo o nome .m4a", async () => {
    const out = await normalizeFile(new File([pad(b(0, 0, 0, 0x20, "ftypM4A "))], "voz.m4a", { type: "audio/x-m4a" }));
    expect(out.ok && out.file.type).toBe("video/mp4");
    expect(out.ok && out.file.name).toBe("voz.m4a");
  });

  it("arquivo que já está certo volta como está (o mesmo objeto)", async () => {
    const f = new File([mp3()], "ok.mp3", { type: "audio/mpeg" });
    const out = await normalizeFile(f);
    expect(out.ok && out.file).toBe(f);
  });

  it("formato que o editor não decodifica => ok:false com o nome do arquivo", async () => {
    const out = await normalizeFile(new File([pad(b(0x00, 0x00, 0x01, 0xba))], "filme.mpg", { type: "video/mpeg" }));
    expect(out).toEqual({ ok: false, name: "filme.mpg" });
  });
});
