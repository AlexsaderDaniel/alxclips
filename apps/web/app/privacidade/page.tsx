import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = { title: "Política de privacidade · ALXclips" };

// Só o que o código faz hoje: mudou prazo, dado guardado ou serviço externo, atualize aqui e a data.
const SECTIONS: LegalSection[] = [
  {
    title: "Quem é o responsável",
    text: ["O ALXclips é mantido por Alexsander Daniel Ribeiro Alencastro, responsável pelo tratamento dos dados pessoais descritos aqui (o controlador, na Lei Geral de Proteção de Dados, LGPD)."],
  },
  {
    title: "Quais dados guardamos",
    items: [
      "Da sua conta: o seu e-mail, o nome que você escolher, a sua senha (guardada só embaralhada, de um jeito que não dá para ler) e a data e a versão dos termos que você aceitou. Também a foto de perfil, se você escolher uma (enviada por você ou copiada da sua Twitch); no site ela aparece só para você. E o país, se você quiser informar, para saber de onde são as pessoas que usam o site.",
      "Da Twitch, quando você a conecta: o número e o nome de usuário, as chaves de acesso que a Twitch entrega, guardadas criptografadas, e a data de criação da conta, conferida na hora e não guardada. Não recebemos a sua senha da Twitch.",
      "Dos monitores: o canal acompanhado, a foto do canal, os horários e os ajustes que você escolheu.",
      "Do chat: contamos mensagens, pessoas diferentes falando, risadas e emotes. Os nomes são lidos só para essa contagem e não guardamos o texto das mensagens.",
      "Dos vídeos: trechos da live, os cortes, o áudio e o que for transcrito dele em texto no nosso próprio servidor, seus projetos, os arquivos que você envia e os vídeos exportados.",
      "Do uso: plano, créditos, exportações, tempo de monitoramento e registros técnicos de erros e de funcionamento.",
      "Da assinatura: o plano, o e-mail informado no formulário de pagamento, a situação, as datas e os valores das cobranças e os códigos que o Mercado Pago dá a elas. Não guardamos o número do cartão: ele é digitado num formulário do Mercado Pago e vai direto para ele.",
      "Do acesso: o seu endereço IP é usado por alguns instantes, na memória do servidor, para limitar o número de pedidos.",
      "Das tentativas de entrar e dos pedidos de link: e-mail, endereço IP e horário, para barrar abuso. São apagados depois de 1 dia (a limpeza acontece quando chega um novo pedido).",
    ],
  },
  {
    title: "Para que usamos",
    items: [
      "Para entregar o serviço que você pediu: entrar na conta, marcar momentos, cortar, editar, exportar e cobrar a assinatura (execução do contrato).",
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
      "Quando um plano pago termina, todos os cortes, projetos, arquivos enviados e vídeos exportados da conta são apagados 3 dias depois do fim do plano, a menos que você assine de novo antes.",
      "Junto com o corte apagamos a cópia em qualidade menor, a miniatura e os arquivos que você enviou para o projeto dele. Os registros do corte (data, canal, nota e transcrição) continuam no banco de dados.",
      "Projetos criados em branco (com os arquivos enviados para eles) ficam guardados até você excluir, pedir a exclusão ou um plano pago terminar (item acima); os dados da conta, até você pedir a exclusão. Algumas exclusões só podem ser feitas por pedido.",
      "A foto de perfil fica guardada até você trocar ou remover, ou até a conta ser excluída.",
      "O login dura até 14 dias; depois é preciso entrar de novo.",
      "Os registros de assinatura e de pagamento continuam guardados depois do cancelamento, pelo tempo que a lei exigir.",
      "Fazemos todo dia uma cópia de segurança do banco de dados, guardada por 14 dias no nosso servidor. Uma cópia vai também para o computador do responsável e, protegida por senha, para o Google Drive, pelo mesmo prazo (um arquivo apagado ainda pode ficar até 30 dias na lixeira do Google). Um dado excluído pode continuar nessas cópias até elas vencerem.",
    ],
  },
  {
    title: "Voz IA",
    text: ["O roteiro é transformado em áudio no nosso próprio servidor. O áudio só fica guardado se você criar um projeto com ele."],
  },
  {
    title: "Com quem os dados passam",
    items: [
      "Twitch: no login ou na conexão da conta, na leitura do chat e do vídeo das lives. As fotos dos canais são carregadas direto dos servidores dela.",
      "Resend: envia os e-mails com o link para criar a conta ou trocar a senha e, para isso, recebe o seu e-mail.",
      "Cloudflare: o captcha Turnstile, nas telas de entrar, criar conta, recuperar a senha e assinar um plano, recebe o seu endereço IP e dados do navegador para saber se é uma pessoa.",
      "Mercado Pago: quando você abre o formulário de assinatura, o seu navegador carrega o formulário dele (com arquivos do Mercado Pago e do Mercado Livre), e eles recebem o seu endereço IP, dados do navegador e o que você digitar ali, como cartão, nome, documento e e-mail. O nosso site recebe só um código temporário do cartão e o e-mail.",
      "StayCloud: empresa de hospedagem onde ficam o site, o banco de dados e os arquivos.",
      "Google: o Google Drive guarda a cópia de segurança do banco de dados protegida por uma senha que o Google não recebe.",
      "Editor de vídeo: algumas ferramentas baixam arquivos de outros serviços (jsDelivr, unpkg, Hugging Face, OpenReel e Google Fonts). Nesses acessos, eles recebem o endereço IP e dados do seu navegador.",
    ],
    text: ["Alguns desses serviços podem tratar dados fora do Brasil."],
  },
  {
    title: "Cookies e dados no navegador",
    text: ["Usamos apenas cookies necessários para o login. O editor também guarda no seu navegador preferências e cópias de trabalho. O nosso site não tem cookies de publicidade nem de medição de audiência. O formulário de pagamento é do Mercado Pago, outra empresa, que pode usar cookies próprios, conforme a política dela."],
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
  return <LegalPage title="Política de privacidade" updated="30 de novembro de 2026" sections={SECTIONS} more={{ href: "/termos", label: "Termos de uso" }} />;
}
