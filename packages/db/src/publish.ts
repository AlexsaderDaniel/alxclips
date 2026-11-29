export type MomentView = {
  id: string;
  monitorId: string;
  score: number;
  reason: string;
  state: string;
  startTs: number;
  endTs: number;
  assetId?: string;
  /** Quando o vídeo do corte é apagado (ms). */
  expiresAt?: number;
  channelLogin?: string;
  /** Formato do perfil de corte; só a lista da API preenche (mensagens em tempo real não trazem). */
  aspect?: "9:16" | "16:9";
};

export const momentChannel = (userId: string) => `moments:${userId}`;

/** Avisa, em tempo real, que um momento nasceu ou mudou para este usuário (e só para ele). */
export async function publishMoment(redis: { publish(channel: string, message: string): Promise<unknown> }, userId: string, moment: MomentView): Promise<void> {
  await redis.publish(momentChannel(userId), JSON.stringify(moment));
}