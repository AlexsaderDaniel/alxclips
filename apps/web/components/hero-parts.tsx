const BIG = "inline-flex items-center gap-3 rounded-[14px] bg-accent px-[26px] py-4 text-[17px] font-bold text-white shadow-[0_10px_30px_rgba(47,91,255,.28)] transition hover:-translate-y-px hover:bg-accent-hover hover:text-white active:translate-y-px";

/** Botão principal da página inicial: criar conta com e-mail. */
export function CreateButton() {
  return <a href="/criar-conta" className={BIG}>Criar conta</a>;
}

/** Botão de entrar com a Twitch (página inicial). */
export function TwitchButton() {
  return (
    <a
      href="/api/auth/login"
      className={BIG}
    >
      <span className="relative inline-block h-[18px] w-5 rounded-[5px] bg-white" aria-hidden>
        <span className="absolute -bottom-1 left-1 border-4 border-transparent border-l-white border-t-white" />
      </span>
      Entrar com Twitch
    </a>
  );
}
