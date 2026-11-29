import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";

export const metadata: Metadata = { title: "Política de privacidade · ALXclips" };

const EMAIL = "contatoalxclips@gmail.com";

// Só o que o código faz hoje: mudou prazo, dado guardado ou serviço externo, atualize aqui e a data.
const SECTIONS: { title: string; text?: string[]; items?: string[] }[] = [
  {
    title: "Quem é o responsável",
    text: ["O ALXclips é mantido por Alexsander Daniel Ribeiro Alencastro, responsável pelo tratamento dos dados pessoais descritos aqui (o controlador, na Lei Geral de Proteção de Dados, LGPD)."],
  },
  {
    title: "Quais dados guardamos",
    items: [
      "Da sua conta: o número e o nome de usuário na Twitch e as chaves de acesso que a Twitch entrega, guardadas criptografadas. Não recebemos a sua senha da Twitch.",
      "Dos monitores: o canal acompanhado, a foto do canal, os horários e os ajustes que você escolheu.",
      "Do chat: contamos mensagens, pessoas diferentes falando, risadas e emotes. Os nomes são lidos só para essa contagem e não guardamos o texto das mensagens.",
      "Dos vídeos: trechos da live, os cortes, o áudio e o que for transcrito dele em texto no nosso próprio servidor, seus projetos, os arquivos que você envia e os vídeos exportados.",
      "Do uso: plano, créditos, exportações, tempo de monitoramento e registros técnicos de erros e de funcionamento.",
    ],
  },
  {
    title: "Para que usamos",
    items: [
      "Para entregar o serviço que você pediu: entrar na conta, marcar momentos, cortar, editar e exportar (execução do contrato).",
      "Para proteger o site, evitar abuso e corrigir falhas (legítimo interesse).",
      "Para cumprir obrigações legais e responder a autoridades quando a lei exigir.",
    ],
    text: ["Não vendemos os seus dados e não mostramos anúncios."],
  },
  {
    title: "Por quanto tempo",
    items: [
      "O trecho temporário da live é apagado depois de cerca de 15 minutos.",
      "Corte descartado é apagado depois de 1 hora; corte não aprovado, depois de 48 horas; corte aprovado, 7 dias depois da aprovação (o prazo para editar ou exportar).",
      "Os vídeos exportados são apagados 7 dias depois de ficarem prontos.",
      "Junto com o corte apagamos a cópia em qualidade menor, a miniatura e os arquivos que você enviou para o projeto dele. Os registros do corte (data, canal, nota e transcrição) continuam no banco de dados.",
      "Projetos criados em branco (com os arquivos enviados para eles) e dados da conta ficam guardados até você excluir ou pedir a exclusão. Algumas exclusões só podem ser feitas por pedido.",
      "O login dura até 14 dias; depois é preciso entrar de novo.",
    ],
  },
  {
    title: "Voz IA",
    text: ["O roteiro é transformado em áudio no nosso próprio servidor. O áudio só fica guardado se você criar um projeto com ele."],
  },
  {
    title: "Com quem os dados passam",
    items: [
      "Twitch: no login, na leitura do chat e do vídeo das lives. As fotos dos canais são carregadas direto dos servidores dela.",
      "StayCloud: empresa de hospedagem onde ficam o site, o banco de dados e os arquivos.",
      "Editor de vídeo: algumas ferramentas baixam arquivos de outros serviços (jsDelivr, unpkg, Hugging Face, OpenReel e Google Fonts). Nesses acessos, eles recebem o endereço IP e dados do seu navegador.",
    ],
    text: ["Alguns desses serviços podem tratar dados fora do Brasil."],
  },
  {
    title: "Cookies e dados no navegador",
    text: ["Usamos apenas cookies necessários para o login. O editor também guarda no seu navegador preferências e cópias de trabalho. Não há cookies de publicidade nem de medição de audiência."],
  },
  {
    title: "Seus direitos",
    text: [
      "Você pode pedir para confirmar se tratamos seus dados, acessar uma cópia, corrigir, excluir, levar para outro serviço, saber com quem foram compartilhados e se opor a um uso. Escreva para o e-mail abaixo; respondemos em até 15 dias.",
      "Você também pode retirar o acesso do ALXclips à sua conta nas configurações de conexões da Twitch e reclamar à Autoridade Nacional de Proteção de Dados (ANPD).",
    ],
  },
  {
    title: "Segurança",
    text: ["O site usa conexão criptografada (HTTPS) e as chaves da Twitch são guardadas criptografadas. Nenhum sistema é totalmente seguro; se houver um incidente relevante, avisaremos as pessoas afetadas e a ANPD, como manda a lei."],
  },
  {
    title: "Mudanças nesta política",
    text: ["Quando o serviço mudar, atualizamos esta página e a data no topo."],
  },
];

export default function PrivacyPage() {
  return (
    // data-landing: tira a largura mínima de computador, para ler no celular
    <div data-landing className="mx-auto max-w-[760px] px-5 py-8 text-[15px]">
      <Link href="/" aria-label="Página inicial" className="inline-block"><Logo size="lg" /></Link>
      <main>
        <h1 className="mb-2 mt-10 font-display text-[34px] font-extrabold leading-tight tracking-[-0.025em]">Política de privacidade</h1>
        <p className="mb-8 text-[13px] text-text-3">Atualizada em 29 de novembro de 2026.</p>
        {SECTIONS.map((s) => (
          <section key={s.title} className="mb-8">
            <h2 className="mb-3 font-display text-xl font-bold">{s.title}</h2>
            {s.items && (
              <ul className="mb-3 list-disc space-y-2 pl-5 leading-relaxed text-text-2">
                {s.items.map((t) => <li key={t}>{t}</li>)}
              </ul>
            )}
            {s.text?.map((t) => <p key={t} className="mb-3 leading-relaxed text-text-2">{t}</p>)}
          </section>
        ))}
        <section className="rounded-card border border-line bg-surface p-6">
          <h2 className="mb-2 font-display text-xl font-bold">Contato</h2>
          <a href={`mailto:${EMAIL}`} className="font-bold">{EMAIL}</a>
        </section>
      </main>
    </div>
  );
}
