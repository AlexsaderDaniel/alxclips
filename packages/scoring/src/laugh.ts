// "kkk", "rsrs", "haha", "ahah", emotes/gírias de risada e emojis de risada. Sem flag 'g': sem estado entre chamadas.
const LAUGH = /k{3,}|(?:rs){2,}|(?:ha){2,}|(?:ah){2,}|\b(?:kekw|lul|lulw|omegalul|lol|lmao)\b|[😂🤣]/iu;

export function isLaugh(text: string): boolean {
  return LAUGH.test(text);
}
