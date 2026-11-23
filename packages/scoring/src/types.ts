/** Mensagem de chat já reduzida ao que a pontuação precisa. O texto nunca é persistido. */
export type ChatEvent = { ts: number; chatterId: string; text: string; emoteCount: number };

/** Chat agregado numa janela de tempo. Só contagens, nunca texto. */
export type ChatWindow = {
  windowStart: number;
  windowMs: number;
  msgs: number;
  uniqueChatters: number;
  emoteMsgs: number;
  laughMsgs: number;
};
