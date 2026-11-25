/**
 * Ao importar uma música maior que o corte, o editor põe o áudio inteiro na linha do tempo: o projeto passa a durar o áudio todo
 * (a barra da prévia vai até 1:58 para um corte de 20 s, o vídeo ocupa só o começo dela, e o render e os créditos acompanham).
 * Aqui se decide quais áudios novos encurtar para terminar junto com o vídeo. O editor aplica (com desfazer) e dá para esticar de novo.
 */
type OrClip = { id: string; mediaId: string; startTime: number; duration: number; inPoint: number; outPoint: number; speed?: number };
type OrProject = {
  mediaLibrary?: { items?: { id: string; type: string }[] };
  timeline?: { tracks?: { clips?: OrClip[] }[] };
};

const SLACK_S = 0.05;
const MIN_FIT_S = 0.5; // sobrando menos que isso, o pedaço que restaria seria inútil: deixa como a pessoa pôs

const allClips = (p: OrProject): OrClip[] => (p.timeline?.tracks ?? []).flatMap((t) => t.clips ?? []);

/** Ids de todos os clipes do projeto (para saber, depois, quais são novos). */
export const clipIds = (p: OrProject): Set<string> => new Set(allClips(p).map((c) => c.id));

export function audioTrimsToFit(p: OrProject, known: Set<string>): { clipId: string; outPoint: number }[] {
  const type = new Map((p.mediaLibrary?.items ?? []).map((i) => [i.id, i.type]));
  const videoEnd = Math.max(0, ...allClips(p).filter((c) => type.get(c.mediaId) === "video").map((c) => c.startTime + c.duration));
  if (videoEnd <= 0) return [];
  const out: { clipId: string; outPoint: number }[] = [];
  for (const c of allClips(p)) {
    if (known.has(c.id) || type.get(c.mediaId) !== "audio") continue;
    if (c.startTime >= videoEnd - MIN_FIT_S || c.startTime + c.duration <= videoEnd + SLACK_S) continue; // começa no fim (ou depois) do vídeo, ou já cabe
    out.push({ clipId: c.id, outPoint: c.inPoint + (videoEnd - c.startTime) * (c.speed ?? 1) });
  }
  return out;
}
