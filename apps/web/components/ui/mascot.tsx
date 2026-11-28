export type MascotPose = "joinha" | "dormindo" | "comemorando" | "confuso";

/** Mascote (cubo da logo), decorativo: o texto ao lado é que explica a tela. */
export function Mascot({ pose, className }: { pose: MascotPose; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/mascote/${pose}.webp`} alt="" aria-hidden draggable={false} className={className} />;
}
