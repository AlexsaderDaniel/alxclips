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
    ],
  },
  {
    title: "Assinatura e pagamento",
    items: [
      "Os preços são os mostrados na tela Planos, por mês. O pagamento é no cartão e quem processa é o Mercado Pago.",
      "A assinatura renova todo mês, no cartão, até você cancelar. O plano é liberado quando a primeira cobrança é aprovada, o que costuma levar cerca de 1 hora. Horas e créditos que sobrarem não acumulam.",
      "Se a renovação for recusada, o plano continua por 3 dias e depois para. O Mercado Pago tenta cobrar de novo e, depois de três mensalidades recusadas, cancela a assinatura.",
      "Você pode cancelar a qualquer momento na tela Planos. Não há nova cobrança e o plano vale até o fim do período já pago.",
      "Arrependimento: na primeira assinatura da conta, até 7 dias depois da primeira cobrança, você pode cancelar e receber o reembolso total pela própria tela Planos, e o plano acaba na hora. Nos outros casos, peça pelo e-mail abaixo. Isso não reduz nenhum direito que a lei garante a você.",
      "Para trocar de plano, você assina o outro pelo valor cheio. Quando esse pagamento é aprovado, o anterior é cancelado, sem desconto dos dias que sobraram.",
      "Quando houver promoção de lançamento na tela, o preço menor vale nas 3 primeiras cobranças, para as 5 primeiras assinaturas e só na primeira de cada conta. Depois vale o preço cheio mostrado junto.",
      "Se uma cobrança acontecer sem liberar um plano, por exemplo numa troca de que você desistiu enquanto processava, o valor é devolvido.",
      "Reembolso ou contestação de uma cobrança no cartão encerra o plano.",
    ],
  },
  {
    title: "Seus arquivos",
    items: [
      "Corte descartado é apagado depois de 1 hora; não aprovado, depois de 48 horas; aprovado, 7 dias depois da aprovação.",
      "Vídeos exportados são apagados 7 dias depois de ficarem prontos.",
      "Se o seu plano pago terminar (cancelamento, reembolso, cartão recusado ou encerramento pela equipe), todos os seus cortes, projetos, arquivos enviados e vídeos exportados são apagados 3 dias depois do fim do plano. Assinando de novo antes disso, nada é apagado. A conta e o histórico de pagamentos continuam guardados.",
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
  return <LegalPage title="Termos de uso" updated="30 de novembro de 2026" sections={SECTIONS} more={{ href: "/privacidade", label: "Política de privacidade" }} />;
}
