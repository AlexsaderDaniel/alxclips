/**
 * Escapa um valor para uso DENTRO de um filtro do ffmpeg (nível do filtergraph e do filtro):
 * barra, aspas simples, dois-pontos, vírgula, ponto e vírgula, colchetes e % ganham barra invertida,
 * e quebras de linha viram "\n" literal. Textos longos de legenda NÃO passam por aqui: vão em arquivo (textfile).
 */
export function escapeDrawtext(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/:/g, "\\:")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .replace(/%/g, "\\%")
    .replace(/\r?\n/g, "\\n");
}

/** Caminho de arquivo como valor de opção de filtro: barras normais e ":" escapado, entre aspas simples. */
export function filterPath(p: string): string {
  return `'${p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "'\\''")}'`;
}
