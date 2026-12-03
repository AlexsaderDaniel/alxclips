/** A tela mostra o tempo do corte a cada tantos ms (cerca de 12 vezes por segundo), não a cada quadro: refazer a página inteira a 60 ou 144 vezes por segundo travava a imagem e deixava o som na frente. */
export const TIME_STEP_MS = 80;

/** Já passou o intervalo desde a última atualização da tela? (`now` e `last` em ms, do relógio do navegador.) */
export const timeDue = (last: number, now: number): boolean => now - last >= TIME_STEP_MS;
