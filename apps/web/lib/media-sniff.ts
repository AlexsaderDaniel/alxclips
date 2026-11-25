/**
 * O OpenReel decide o que aceita pelo tipo MIME que o navegador informa para o arquivo, e só conhece alguns. Um MP3 com extensão
 * .mpeg chega como "video/mpeg"; um .m4a como "audio/x-m4a"; e há arquivos sem tipo nenhum. Nesses casos o editor recusa em silêncio.
 * Aqui o formato é descoberto pelo conteúdo e o arquivo é entregue ao editor com o tipo (e a extensão) certos.
 */

/** Os tipos da lista do OpenReel (mediabunny-engine.ts). */
const ACCEPTED = new Set([
  "video/mp4", "video/webm", "video/quicktime", "video/x-matroska",
  "audio/mpeg", "audio/mp3", "audio/wav", "audio/ogg", "audio/aac", "audio/flac", "audio/webm",
  "image/jpeg", "image/png", "image/webp", "image/gif",
]);
export const editorAccepts = (mime: string): boolean => ACCEPTED.has(mime.split(";")[0]!.trim().toLowerCase());

/** Extensões que servem para cada formato descoberto (se a do arquivo for outra, ela é trocada). */
const EXT_OK: Record<string, string[]> = {
  mp3: ["mp3"], aac: ["aac"], wav: ["wav"], ogg: ["ogg", "oga", "opus"], flac: ["flac"],
  m4a: ["m4a", "m4b"], mp4: ["mp4", "m4v"], mov: ["mov", "qt"], webm: ["webm"], mkv: ["mkv"],
  jpg: ["jpg", "jpeg"], png: ["png"], gif: ["gif"], webp: ["webp"],
};

const ascii = (b: Uint8Array, from: number, len: number) => String.fromCharCode(...b.slice(from, from + len));

export function mimeFromBytes(b: Uint8Array): { mime: string; ext: string } | null {
  if (b.length < 4) return null;
  if (ascii(b, 0, 3) === "ID3") return { mime: "audio/mpeg", ext: "mp3" };
  if (b[0] === 0xff && ((b[1]! & 0xf6) === 0xf0)) return { mime: "audio/aac", ext: "aac" }; // ADTS
  if (b[0] === 0xff && ((b[1]! & 0xe0) === 0xe0) && ((b[1]! >> 1) & 3) !== 0) return { mime: "audio/mpeg", ext: "mp3" }; // quadros MPEG de áudio
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WAVE") return { mime: "audio/wav", ext: "wav" };
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (ascii(b, 0, 4) === "OggS") return { mime: "audio/ogg", ext: "ogg" };
  if (ascii(b, 0, 4) === "fLaC") return { mime: "audio/flac", ext: "flac" };
  if (ascii(b, 4, 4) === "ftyp") {
    const brand = ascii(b, 8, 4);
    if (brand === "qt  ") return { mime: "video/quicktime", ext: "mov" };
    return { mime: "video/mp4", ext: brand === "M4A " || brand === "M4B " ? "m4a" : "mp4" };
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { mime: "video/webm", ext: "webm" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (b[0] === 0x89 && ascii(b, 1, 3) === "PNG") return { mime: "image/png", ext: "png" };
  if (ascii(b, 0, 4) === "GIF8") return { mime: "image/gif", ext: "gif" };
  return null; // inclusive MPEG de vídeo de verdade (00 00 01 BA), que o editor não decodifica
}

export type Normalized = { ok: true; file: File } | { ok: false; name: string };

/** Arquivo que o editor aceita volta como está; senão, o formato é descoberto pelo conteúdo e ele volta com o tipo e a extensão certos. */
export async function normalizeFile(file: File, FileCtor: typeof File = File): Promise<Normalized> {
  if (editorAccepts(file.type)) return { ok: true, file };
  const sniff = mimeFromBytes(new Uint8Array(await file.slice(0, 32).arrayBuffer()));
  if (!sniff) return { ok: false, name: file.name };
  let { mime, ext } = sniff;
  const dot = file.name.lastIndexOf(".");
  const base = dot > 0 ? file.name.slice(0, dot) : file.name;
  const cur = (dot > 0 ? file.name.slice(dot + 1) : "").toLowerCase();
  if (ext === "webm" && cur === "mkv") [mime, ext] = ["video/x-matroska", "mkv"]; // mesmo contêiner; a extensão diz qual
  const name = EXT_OK[ext]?.includes(cur) ? file.name : `${base}.${ext}`;
  // `FileCtor` é o File do contexto onde o arquivo vai ser usado: o editor está num iframe (outro "mundo" do JavaScript) e checa
  // `instanceof Blob/File` do próprio contexto; um arquivo criado na página de fora não passa nessa checagem
  return { ok: true, file: new FileCtor([file], name, { type: mime }) };
}
