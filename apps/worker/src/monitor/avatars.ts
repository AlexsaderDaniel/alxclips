import type { Pool } from "pg";

/**
 * Busca a foto de perfil dos canais que ainda não têm (monitores criados antes da foto existir, ou quando a Twitch
 * não respondeu na criação). Um único pedido por rodada, até 100 canais. Falha da Twitch não derruba nada: tenta de novo na próxima.
 * Devolve quantos monitores receberam foto.
 */
export async function fillAvatars(
  pool: Pool,
  fetchProfiles: (channelIds: string[]) => Promise<Map<string, string>>,
  log: (line: string) => void = () => undefined,
): Promise<number> {
  // só ids numéricos da Twitch: um id inválido faria a Twitch recusar o lote inteiro
  const ids = (await pool.query("SELECT DISTINCT channel_id FROM monitors WHERE avatar_url IS NULL AND channel_id ~ '^[0-9]+$' ORDER BY channel_id LIMIT 100")).rows.map((r) => r.channel_id as string);
  if (!ids.length) return 0;
  let found: Map<string, string>;
  try {
    found = await fetchProfiles(ids);
  } catch (err) {
    log(`não consegui buscar as fotos agora: ${(err as Error).message}`);
    return 0;
  }
  let n = 0;
  for (const [channelId, url] of found) {
    n += (await pool.query("UPDATE monitors SET avatar_url = $2 WHERE channel_id = $1 AND avatar_url IS NULL", [channelId, url])).rowCount ?? 0;
  }
  return n;
}
