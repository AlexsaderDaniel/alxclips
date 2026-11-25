/**
 * Efeitos próprios do ALXclips: plugins do editor (OpenReel) em public/alx-plugins/<id>/ (plugin.json + shader.wgsl).
 * A página lê os arquivos e manda ao editor (mensagem alx:plugins, veja patches/openreel-bridge.patch), que instala os que
 * faltam ou estão em outra versão. Para um efeito novo: crie a pasta, acrescente o id em index.json e aumente a versão ao mudar.
 */
export type PluginBundle = { id: string; version: string; files: Record<string, string> };

/** `get` devolve o texto de um arquivo dentro de alx-plugins (fetch no navegador, leitura de disco nos testes). */
export async function loadPlugins(get: (path: string) => Promise<string>): Promise<PluginBundle[]> {
  const { plugins } = JSON.parse(await get("index.json")) as { plugins: string[] };
  const out: PluginBundle[] = [];
  for (const id of plugins) {
    const manifestText = await get(`${id}/plugin.json`);
    const m = JSON.parse(manifestText) as { version: string; shader?: { file: string }; cpu?: { file: string } };
    const files: Record<string, string> = { "plugin.json": manifestText };
    for (const f of [m.shader?.file, m.cpu?.file]) if (f) files[f] = await get(`${id}/${f}`);
    out.push({ id, version: m.version, files });
  }
  return out;
}

export const fetchPlugin = async (path: string): Promise<string> => {
  const r = await fetch(`/alx-plugins/${path}`, { cache: "no-cache" });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.text();
};
