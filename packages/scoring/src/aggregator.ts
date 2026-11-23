import { isLaugh } from "./laugh";
import type { ChatEvent, ChatWindow } from "./types";

type Acc = { msgs: number; chatters: Set<string>; emoteMsgs: number; laughMsgs: number };
const emptyAcc = (): Acc => ({ msgs: 0, chatters: new Set(), emoteMsgs: 0, laughMsgs: 0 });

/**
 * Agrupa mensagens em janelas de tamanho fixo. `push` devolve as janelas que o novo evento fechou
 * (inclusive as vazias de lacunas); `flush` fecha as que já terminaram até `now`.
 */
export class ChatAggregator {
  /** Eventos ignorados por pertencerem a uma janela já fechada. */
  dropped = 0;
  private cursor: number | null = null; // início da janela em acumulação
  private cur: Acc = emptyAcc();

  constructor(private readonly windowMs = 5000) {}

  push(e: ChatEvent): ChatWindow[] {
    const ws = Math.floor(e.ts / this.windowMs) * this.windowMs;
    if (this.cursor === null) this.cursor = ws;
    if (ws < this.cursor) {
      this.dropped++;
      return [];
    }
    const out: ChatWindow[] = [];
    while (this.cursor < ws) out.push(this.closeCurrent());
    this.cur.msgs++;
    this.cur.chatters.add(e.chatterId);
    if (e.emoteCount > 0) this.cur.emoteMsgs++;
    if (isLaugh(e.text)) this.cur.laughMsgs++;
    return out;
  }

  flush(now: number): ChatWindow[] {
    const out: ChatWindow[] = [];
    while (this.cursor !== null && this.cursor + this.windowMs <= now) out.push(this.closeCurrent());
    return out;
  }

  /** Fecha a janela corrente se ela já tem mensagens (fim da live ou do chat). Sem mensagens, não devolve nada. */
  drain(): ChatWindow[] {
    return this.cursor !== null && this.cur.msgs > 0 ? [this.closeCurrent()] : [];
  }

  private closeCurrent(): ChatWindow {
    const w: ChatWindow = {
      windowStart: this.cursor as number,
      windowMs: this.windowMs,
      msgs: this.cur.msgs,
      uniqueChatters: this.cur.chatters.size,
      emoteMsgs: this.cur.emoteMsgs,
      laughMsgs: this.cur.laughMsgs,
    };
    this.cursor = (this.cursor as number) + this.windowMs;
    this.cur = emptyAcc();
    return w;
  }
}
