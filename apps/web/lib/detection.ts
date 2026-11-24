export type Detection = "chat" | "audio" | "both";

/** Detecção sugerida a partir dos tipos de momento do Perfil de corte. Risada sai do próprio detector de chat; grito é volume. */
export function detectionFromTypes(types: string[]): Detection {
  const chat = types.some((t) => t === "chat_spike" || t === "laughter");
  const volume = types.some((t) => t === "hype" || t === "scream");
  return chat && volume ? "both" : volume ? "audio" : "chat";
}
