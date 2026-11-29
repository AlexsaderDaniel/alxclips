import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = { title: "Termos de uso · ALXclips" };

// Só o que o produto faz hoje: mudou prazo, plano ou cobrança, atualize aqui, na privacidade e a data.
const SECTIONS: LegalSection[] = [
  {
    title: "Quem somos",
    text: [
      "O ALXclips é mantido por Alexsander Daniel Ribeiro Alencastro. Ao usar o site, você concorda com estes termos. Se não concordar, não use.",
      "O ALXclips é um serviço independente e não é afiliado à Twitch.",
    ],
  },
  {
    title: "O que o site faz",
    text: ["Acompanha lives da Twitch, marca momentos, corta o vídeo para você revisar, abre o corte num editor e exporta o arquivo. O site está em testes: pode mudar, falhar ou ficar fora do ar, e um momento ou corte pode se perder."],
  },
  {
    title: "Quem pode usar",
    items: [
      "Somente maiores de 18 anos.",
      "Para criar a conta é preciso aceitar estes termos e a política de privacidade. Para ligar monitores, conecte a sua conta da Twitch.",
      "A conta é pessoal: não a empreste e avise se alguém a usar sem a sua permissão.",
    ],
  },
  {
    title: "O conteúdo é responsabilidade sua",
    items: [
      "Só monitore, corte, envie e publique conteúdo que seja seu ou que você tenha permissão para usar, inclusive a imagem das pessoas, a transmissão do canal e as músicas.",
      "Você responde pelo que publica e por seguir as regras das plataformas onde publica, incluindo as da Twitch.",
      "Não use o site para nada ilegal, para ofender ou enganar alguém, para burlar os limites ou para sobrecarregar o serviço.",
      "Você continua dono do que é seu. Você nos autoriza a guardar e processar os arquivos só para entregar o serviço.",
    ],
  },
  {
    title: "Remoção de conteúdo e suspensão",
    text: [
      "Podemos remover conteúdo e suspender ou encerrar contas que descumpram estes termos ou a lei, ou diante de reclamação de quem tem direito sobre o material.",
      "Se um conteúdo seu aparecer no ALXclips sem permissão, escreva para o e-mail abaixo dizendo o que é e por que o direito é seu.",
    ],
  },
  {
    title: "Planos e créditos",
    items: [
      "Cada plano tem limites de canais, horas de monitoramento, créditos e armazenamento, mostrados na tela Planos.",
      "O teste grátis dura 7 dias e começa quando você conecta a Twitch. Cada conta da Twitch dá direito a um teste.",
      "Exportar vídeo e gerar voz consomem créditos. Créditos não valem dinheiro nem podem ser transferidos.",
      "Hoje não há cobrança pelo site. Antes de existir pagamento, as regras de preço, cancelamento e reembolso serão publicadas aqui.",
    ],
  },
  {
    title: "Seus arquivos",
    items: [
      "Corte descartado é apagado depois de 1 hora; não aprovado, depois de 48 horas; aprovado, 7 dias depois da aprovação.",
      "Vídeos exportados são apagados 7 dias depois de ficarem prontos.",
      "O site não é um lugar para guardar arquivos: baixe o que quiser manter.",
    ],
  },
  {
    title: "Nossa responsabilidade",
    text: ["Cuidamos do serviço, mas não prometemos que ficará sempre no ar nem que vai gerar audiência ou dinheiro. Nada nestes termos tira direitos que a lei brasileira garante a você, inclusive os de consumidor. Valem as leis do Brasil."],
  },
  {
    title: "Mudanças nestes termos",
    text: ["Quando o serviço mudar, atualizamos esta página e a data no topo."],
  },
];

export default function TermsPage() {
  return <LegalPage title="Termos de uso" updated="29 de novembro de 2026" sections={SECTIONS} more={{ href: "/privacidade", label: "Política de privacidade" }} />;
}
