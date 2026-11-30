import { PlanCards } from "@/components/plan-cards";
import { TRIAL } from "@/lib/plan-table";
import { MAX_SCRIPT_CHARS } from "@/lib/voice-options";
import { CreateButton, TwitchButton } from "./hero-parts";
import { FEATURE_ART, STEP_ART } from "./landing-art";
import { LiveDemo } from "./landing-live";
import { RevealOnScroll } from "./landing-reveal";
import { Logo } from "./ui/logo";
import { Mascot } from "./ui/mascot";

// Só recursos que existem hoje: ao mudar o produto, atualize os textos daqui.
const STEPS = [
  { title: "Cole o link da live", text: "Informe o canal da Twitch e como marcar os momentos. Os cortes saem com até 2 minutos." },
  { title: "Os momentos são marcados", text: "Pelo chat, pelo volume da live ou pelos dois. Passou algo sem marcação? O botão Cortar agora guarda os últimos 45 segundos." },
  { title: "Você revisa", text: "Cada corte chega com nota e motivo. Ajuste o começo e o fim, aprove ou descarte." },
  { title: "Edite e exporte", text: "Abra o corte no editor, finalize do seu jeito e baixe o vídeo em MP4." },
];

const FORMATS = [
  { title: "Vertical (9:16)", text: "Para Shorts, TikTok e Reels. Se a live tem câmera, marque onde ela está: ela fica em cima e você enquadra a ação embaixo." },
  { title: "Horizontal (16:9)", text: "A tela inteira da live, do jeito que foi transmitida." },
];

const FEATURES = [
  { title: "Editor no navegador", text: "Linha do tempo em português, formatos 9:16, 16:9, 1:1 e 4:5, em 720p ou 1080p, a até 60 quadros por segundo." },
  { title: "Cortar com IA", text: "Atalhos no editor para cortar silêncios, encontrar cortes de cena e separar destaques." },
  { title: "Voz IA", text: `Escreva um roteiro de até ${MAX_SCRIPT_CHARS} letras e gere a narração em português, com cinco vozes para escolher.` },
];

const FAQ = [
  { q: "Preciso criar uma conta?", a: "Sim: com e-mail, senha e o nome que você quiser. Para ligar os monitores, você conecta depois a sua conta da Twitch." },
  { q: "Preciso instalar alguma coisa?", a: "Não. Tudo roda no navegador." },
  { q: "Funciona no celular?", a: "Esta página, sim. O painel e o editor foram feitos para a tela do computador." },
  { q: "Os cortes aparecem na hora?", a: "Nos primeiros 1 a 2 minutos o monitor só aprende o ritmo normal da live. Depois disso ele começa a marcar os momentos." },
  { q: "Por quanto tempo os cortes ficam guardados?", a: "O vídeo da live fica guardado só por alguns minutos. Corte descartado some em 1 hora e pendente em 48 horas. Aprovado, você tem 7 dias para editar ou exportar. O vídeo exportado fica 7 dias para baixar." },
  { q: "Posso cortar qualquer live?", a: "Use apenas lives que você tem direito ou permissão para cortar e publicar." },
];

const H2 = "font-display text-[30px] font-extrabold leading-[1.1] tracking-[-0.025em] text-balance md:text-4xl";
const CARD = "rounded-card border border-line bg-surface p-6 transition hover:-translate-y-1 hover:border-accent";
// posição do item no grupo: escalona as entradas
const at = (i: number) => ({ "--i": i }) as React.CSSProperties;
const WRAP = "mx-auto w-full max-w-[1180px] px-5 md:px-10";
const NAV = "hidden font-semibold text-text-2 hover:text-text sm:block";

/** Página pública de apresentação (/ sem sessão). Funciona do celular ao computador. */
export function Landing({ erro, emailAuth, paid }: { erro?: string; emailAuth?: boolean; paid?: boolean }) {
  // sem as chaves do e-mail só dá para entrar quem já tem conta
  const cta = emailAuth ? <CreateButton /> : <TwitchButton />;
  return (
    <div data-landing className="text-[15px]">
      <RevealOnScroll />
      <div className="bg-[radial-gradient(120%_90%_at_85%_10%,#101a3d_0%,#0a0a0b_55%)]">
        <header className={`${WRAP} flex items-center justify-between gap-4 py-5`}>
          <Logo size="lg" />
          <nav aria-label="Página" className="flex items-center gap-6">
            <a href="#como-funciona" className={NAV}>Como funciona</a>
            <a href="#preco" className={NAV}>Preço</a>
            <a href="#duvidas" className={NAV}>Dúvidas</a>
            <a href={emailAuth ? "/entrar" : "/api/auth/login"} className="rounded-control border border-line-2 bg-surface-2 px-4 py-2.5 font-bold text-text hover:border-accent hover:text-text">Entrar</a>
          </nav>
        </header>

        <section className={`${WRAP} grid items-center gap-6 pt-8 lg:min-h-[640px] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,.95fr)] lg:pt-0`}>
          <div className="min-w-0">
            <h1 style={at(1)} className="alx-rise mb-[22px] font-display text-[44px] font-extrabold leading-none tracking-[-0.035em] md:text-[60px] md:leading-[.98] lg:text-[54px] xl:text-[68px]">
              <span className="block">Cole a live.</span> A gente acha os <span className="text-accent-soft">melhores momentos.</span>
            </h1>
            <p style={at(2)} className="alx-rise mb-9 max-w-[480px] text-lg leading-normal text-text-2">
              O ALXclips acompanha o chat e o volume da live e entrega cortes prontos, com nota e motivo. Você aprova, edita e exporta.
            </p>
            <div style={at(3)} className="alx-rise">
              {erro === "negado" && <p role="alert" className="mb-4 text-danger-text">Você cancelou o login na Twitch. Tente de novo quando quiser.</p>}
              {erro === "sem-conta" && <p role="alert" className="mb-4 text-danger-text">Essa Twitch ainda não tem conta aqui.{emailAuth && " Crie a sua com e-mail e conecte a Twitch depois."}</p>}
              {cta}
              {emailAuth ? (
                <p className="mt-4 text-[13px] text-text-3">
                  Já usava com a Twitch? <a href="/api/auth/login" className="font-semibold">Entrar com Twitch</a>. Painel e editor para usar no computador.
                </p>
              ) : (
                <p className="mt-4 text-[13px] text-text-3">Contas novas em breve. Painel e editor para usar no computador.</p>
              )}
            </div>
          </div>
          <LiveDemo />
        </section>
      </div>

      <main>
        <section id="como-funciona" className={`${WRAP} scroll-mt-6 py-16 md:py-24`}>
          <h2 data-reveal="" className={`${H2} mb-8`}>Da live ao MP4 em quatro passos</h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} data-reveal="" style={at(i)} className={CARD}>
                {STEP_ART[i]}
                <span className="alx-step mb-4 flex h-8 w-8 items-center justify-center rounded-full bg-accent font-extrabold text-white" aria-hidden>{i + 1}</span>
                <h3 className="mb-2 font-display text-xl font-bold">{s.title}</h3>
                <p className="leading-relaxed text-text-2">{s.text}</p>
              </li>
            ))}
          </ol>
          <h3 data-reveal="" className="mb-4 mt-12 font-display text-2xl font-bold">Vertical ou horizontal, você escolhe depois</h3>
          <ul className="grid gap-4 md:grid-cols-2">
            {FORMATS.map((f, i) => (
              <li key={f.title} data-reveal="" style={at(i)} className="rounded-card border border-line px-6 py-4">
                <b className="font-display text-lg">{f.title}</b>
                <span className="block text-text-2">{f.text}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${WRAP} pb-16 md:pb-24`}>
          <h2 data-reveal="" className={`${H2} mb-8`}>Depois do corte, tudo no mesmo lugar</h2>
          <ul className="grid gap-4 md:grid-cols-3">
            {FEATURES.map((f, i) => (
              <li key={f.title} data-reveal="" style={at(i)} className={CARD}>
                {FEATURE_ART[i]}
                <h3 className="mb-2 font-display text-xl font-bold">{f.title}</h3>
                <p className="leading-relaxed text-text-2">{f.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="preco" className={`${WRAP} scroll-mt-6 pb-16 md:pb-24`}>
          <div data-reveal="" className="alx-glow rounded-panel border-[1.5px] border-accent bg-[#141a30] p-7 md:p-10">
            <h2 className={`${H2} mb-4`}>Planos</h2>
            <p className="mb-6 max-w-[720px] text-lg leading-relaxed text-text-2">
              O teste grátis de {TRIAL.days} dias começa quando você conecta a Twitch: {TRIAL.channels} canal, {TRIAL.hours} horas monitoradas e {TRIAL.credits} créditos. {paid ? "Assine na tela Planos, com cartão." : "Pagamento em breve: por enquanto o plano é liberado pela equipe."}
            </p>
            <PlanCards />
            <p className="mt-5 text-[14px] leading-relaxed text-text-2">
              Exportar 10 segundos usa 1 crédito (30 fps) ou 2 (60 fps); Voz IA usa 1 crédito a cada 100 letras. Horas e créditos não acumulam de um mês para o outro.
            </p>
          </div>
        </section>

        <section id="duvidas" className={`${WRAP} scroll-mt-6 pb-16 md:pb-24`}>
          <h2 data-reveal="" className={`${H2} mb-6`}>Dúvidas</h2>
          <div className="max-w-[760px]">
            {FAQ.map((f, i) => (
              <details key={f.q} data-reveal="" style={at(i % 3)} className="alx-faq border-b border-line">
                <summary className="cursor-pointer py-4 text-base font-bold transition-colors hover:text-accent-soft">{f.q}</summary>
                <p className="pb-5 leading-relaxed text-text-2">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={`${WRAP} flex flex-col items-center pb-20 text-center md:pb-28`}>
          <div data-reveal="" className="mb-6">
            <Mascot pose="comemorando" className="alx-jump h-[180px] w-auto md:h-[220px]" />
          </div>
          <h2 data-reveal="" style={at(1)} className={`${H2} mb-7 max-w-[620px]`}>Deixe o monitor de olho na live enquanto você faz outra coisa.</h2>
          {cta}
        </section>
      </main>

      <footer className="border-t border-line">
        <div className={`${WRAP} flex flex-col gap-3 py-8 md:flex-row md:items-center md:justify-between`}>
          <Logo />
          <p className="text-[13px] text-text-3">O ALXclips é um serviço independente e não é afiliado à Twitch.</p>
          <div className="flex gap-4">
            <a href="/termos" className="text-[13px] font-semibold text-text-2 hover:text-text">Termos de uso</a>
            <a href="/privacidade" className="text-[13px] font-semibold text-text-2 hover:text-text">Política de privacidade</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
