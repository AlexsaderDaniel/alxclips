/** Miniatura abstrata em tons de azul e cinza (nunca imagens de pessoas), como no protótipo. */
export function gradient(hue: number, a = 0): string {
  const H = 205 + (hue % 50);
  return `radial-gradient(circle at ${68 - (a % 30)}% ${28 + (a % 40)}%,hsla(${H + 15},75%,72%,.5) 0 17%,transparent 18%),radial-gradient(circle at ${25 + (a % 20)}% 78%,hsla(${H - 10},60%,60%,.28) 0 24%,transparent 25%),linear-gradient(160deg,hsl(${H},52%,36%),hsl(${H + 15},45%,12%))`;
}

/** Matiz estável a partir de um texto (o mesmo canal tem sempre a mesma cor). */
export function hueOf(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export const mmss = (s: number): string => {
  const t = Math.max(0, s);
  return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
};
