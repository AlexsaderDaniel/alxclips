/** 1 crédito por 10 s de vídeo renderizado (valor inicial a medir no beta), no mínimo 1. */
export function creditsFor(action: "render", params: { seconds: number }): number {
  if (action === "render") return Math.max(1, Math.ceil(params.seconds / 10));
  throw new Error(`ação desconhecida: ${action}`);
}
