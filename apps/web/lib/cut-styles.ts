/**
 * Estilos de corte (Monitores): três jeitos prontos de dizer à IA o tamanho e o ritmo dos cortes, no lugar da página de Perfil de corte.
 * Cada monitor guarda o seu (um perfil próprio); o ajuste fino ("Avançado") troca só as margens e o intervalo.
 * Puro (sem banco), para a tela e a rota usarem o mesmo.
 */
export type CutStyle = "curto" | "padrao" | "longo";
export type ProfileSpec = { minDurationMs: number; maxDurationMs: number; padBeforeMs: number; padAfterMs: number; minGapMs: number; aspect: "9:16" | "16:9" };
/** Ajuste fino, em segundos. */
export type Advanced = { padBeforeS?: number; padAfterS?: number; minGapS?: number };

export const STYLE_OPTIONS: { v: CutStyle; label: string; sub: string; spec: Omit<ProfileSpec, "aspect"> }[] = [
  { v: "curto", label: "Curto", sub: "10 a 30 s · Shorts e TikTok", spec: { minDurationMs: 10_000, maxDurationMs: 30_000, padBeforeMs: 8_000, padAfterMs: 4_000, minGapMs: 45_000 } },
  { v: "padrao", label: "Padrão", sub: "15 a 60 s · serve para quase tudo", spec: { minDurationMs: 15_000, maxDurationMs: 60_000, padBeforeMs: 12_000, padAfterMs: 8_000, minGapMs: 60_000 } },
  { v: "longo", label: "Longo", sub: "30 a 90 s · mais contexto", spec: { minDurationMs: 30_000, maxDurationMs: 90_000, padBeforeMs: 15_000, padAfterMs: 10_000, minGapMs: 90_000 } },
];

/** Limites do ajuste fino, em segundos (os mesmos que a página de Perfil usava). */
export const ADVANCED_LIMITS = {
  padBeforeS: { min: 0, max: 20 },
  padAfterS: { min: 0, max: 20 },
  minGapS: { min: 10, max: 300 },
} as const;

const ok = (n: unknown, k: keyof typeof ADVANCED_LIMITS): n is number => typeof n === "number" && Number.isInteger(n) && n >= ADVANCED_LIMITS[k].min && n <= ADVANCED_LIMITS[k].max;

/** Perfil (em milissegundos) do estilo + proporção + ajuste fino, ou a mensagem do primeiro erro. */
export function styleProfile(style: unknown, aspect: unknown, advanced?: unknown): { ok: true; value: ProfileSpec } | { ok: false; error: string } {
  const base = STYLE_OPTIONS.find((s) => s.v === style);
  if (!base) return { ok: false, error: "Escolha o estilo do corte: curto, padrão ou longo." };
  if (aspect !== "9:16" && aspect !== "16:9") return { ok: false, error: "O formato dos cortes deve ser 9:16 ou 16:9." };
  const value: ProfileSpec = { ...base.spec, aspect };
  if (advanced === undefined || advanced === null) return { ok: true, value };
  if (typeof advanced !== "object" || Array.isArray(advanced)) return { ok: false, error: "Ajuste fino inválido." };
  const a = advanced as Record<string, unknown>;
  const map = { padBeforeS: "padBeforeMs", padAfterS: "padAfterMs", minGapS: "minGapMs" } as const;
  for (const k of Object.keys(map) as (keyof typeof map)[]) {
    if (a[k] === undefined) continue;
    if (!ok(a[k], k)) return { ok: false, error: `Ajuste fino fora do limite (${ADVANCED_LIMITS[k].min} a ${ADVANCED_LIMITS[k].max} segundos).` };
    value[map[k]] = (a[k] as number) * 1000;
  }
  return { ok: true, value };
}
