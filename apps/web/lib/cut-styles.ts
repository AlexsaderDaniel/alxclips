/**
 * Perfil dos cortes (Monitores): um só para todos, de até 2 minutos; o corte tem o tamanho do momento.
 * Cada monitor guarda o seu (um perfil próprio); o ajuste fino ("Avançado") troca só as margens e o intervalo.
 * O formato (vertical ou horizontal) é escolhido depois, em cada corte; todos começam em vertical.
 * Puro (sem banco), para a tela e a rota usarem o mesmo.
 */
export type ProfileSpec = { minDurationMs: number; maxDurationMs: number; padBeforeMs: number; padAfterMs: number; minGapMs: number; aspect: "9:16" | "16:9" };
/** Ajuste fino, em segundos. */
export type Advanced = { padBeforeS?: number; padAfterS?: number; minGapS?: number };

export const CUT_SPEC: ProfileSpec = { minDurationMs: 15_000, maxDurationMs: 120_000, padBeforeMs: 12_000, padAfterMs: 8_000, minGapMs: 60_000, aspect: "9:16" };

/** Limites do ajuste fino, em segundos (os mesmos que a página de Perfil usava). */
export const ADVANCED_LIMITS = {
  padBeforeS: { min: 0, max: 20 },
  padAfterS: { min: 0, max: 20 },
  minGapS: { min: 10, max: 300 },
} as const;

const ok = (n: unknown, k: keyof typeof ADVANCED_LIMITS): n is number => typeof n === "number" && Number.isInteger(n) && n >= ADVANCED_LIMITS[k].min && n <= ADVANCED_LIMITS[k].max;

/** Perfil (em milissegundos) com o ajuste fino aplicado, ou a mensagem do primeiro erro. */
export function cutProfile(advanced?: unknown): { ok: true; value: ProfileSpec } | { ok: false; error: string } {
  const value: ProfileSpec = { ...CUT_SPEC };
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
