export type MomentView = {
  id: string;
  monitorId: string;
  score: number;
  reason: string;
  state: string;
  startTs: number;
  endTs: number;
  assetId?: string;
  channelLogin?: string;
};

export const momentChannel = (userId: string) => `moments:${userId}`;

/** Avisa, em tempo real, que um momento nasceu ou mudou para este usuário (e só para ele). */
export async function publishMoment(redis: { publish(channel: string, message: string): Promise<unknown> }, userId: string, moment: MomentView): Promise<void> {
  await redis.publish(momentChannel(userId), JSON.stringify(moment));
}