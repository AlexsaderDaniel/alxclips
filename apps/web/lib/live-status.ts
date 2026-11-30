/** Canal da Twitch -> está no ar? `null` = não deu para saber. */
export type LiveStatus = (channelIds: string[]) => Promise<Map<string, boolean | null>>;

const TTL_MS = 60_000;

/** A tela pergunta a cada 5 s: cada resposta (inclusive a falha) vale 1 min antes de perguntar de novo à Twitch. */
export function cachedLive(fetchLive: (ids: string[]) => Promise<Set<string>>, now: () => number = Date.now): LiveStatus {
  const seen = new Map<string, { live: boolean | null; at: number }>();
  return async (channelIds) => {
    const ids = [...new Set(channelIds)];
    const t = now();
    const stale = ids.filter((id) => t - (seen.get(id)?.at ?? -Infinity) >= TTL_MS);
    if (stale.length) {
      const on = await fetchLive(stale).catch(() => null);
      for (const id of stale) seen.set(id, { live: on ? on.has(id) : null, at: t });
    }
    return new Map(ids.map((id) => [id, seen.get(id)!.live]));
  };
}
