// Trilha principal magnética (como no CapCut): depois de soltar um clipe na primeira trilha de vídeo, os clipes
// escorregam para a esquerda e fecham os vãos (o primeiro vai para 0:00; cada um cola no fim do anterior).
// Só puxa para a esquerda: nunca cria sobreposição. Este arquivo é copiado para o OpenReel por scripts/build-openreel.mjs.
type MagnetClip = { id: string; startTime: number; duration: number };
type MagnetTrack = { type: string; clips: readonly MagnetClip[] };

export type MagnetMove = { clipId: string; startTime: number };

/** Movimentos (em ordem) para fechar os vãos da trilha principal, onde `clipId` foi solto; vazio se ele não está nela. */
export function magnetMoves(tracks: readonly MagnetTrack[], clipId: string): MagnetMove[] {
  const main = tracks.find((t) => t.type === "video");
  if (!main || !main.clips.some((c) => c.id === clipId)) return [];
  const moves: MagnetMove[] = [];
  let end = 0;
  for (const c of [...main.clips].sort((a, b) => a.startTime - b.startTime)) {
    const start = Math.min(c.startTime, end);
    if (start < c.startTime - 1e-6) moves.push({ clipId: c.id, startTime: start });
    end = Math.max(end, start + c.duration);
  }
  return moves;
}
