/** Exportar: 1 crédito a cada 10 s (o dobro acima de 30 fps). Voz IA: 1 a cada 100 letras. Sempre no mínimo 1. */
export function creditsFor(action: "render", params: { seconds: number; fps?: number }): number;
export function creditsFor(action: "tts", params: { chars: number }): number;
export function creditsFor(action: "render" | "tts", p: { seconds?: number; fps?: number; chars?: number }): number {
  if (action === "render") return Math.max(1, Math.ceil(p.seconds! / 10)) * ((p.fps ?? 30) > 30 ? 2 : 1);
  if (action === "tts") return Math.max(1, Math.ceil(p.chars! / 100));
  throw new Error(`ação desconhecida: ${action}`);
}
