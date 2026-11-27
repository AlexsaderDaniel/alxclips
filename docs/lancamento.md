# ALXclips: o que é preciso para lançar

Pesquisa feita em 26/11/2026. **Não é parecer jurídico nem contábil:** leis, taxas e regras mudam; confirme com advogado e contador antes de cobrar.

## 0. O ponto que decide tudo: as regras da Twitch

- Os [Termos de Serviço](https://legal.twitch.com/en/legal/terms-of-service/) proíbem baixar qualquer parte do serviço sem permissão, uso comercial do serviço e dos materiais (seção 7) e acesso por meios automáticos (seção 10, xi).
- O [Acordo de Desenvolvedor](https://legal.twitch.com/legal/developer-agreement/) proíbe guardar cópias de conteúdo da Twitch sem autorização escrita, sem controlar os direitos, ou além de um cache de 24 h sem compartilhar; também proíbe vender ou monetizar dados da Twitch.
- **A gravação da live por streamlink (modo B), que é o centro do produto hoje, bate de frente com isso.** Cobrar por ela aumenta o risco: a Twitch pode revogar o aplicativo (o login para junto), banir contas ou notificar; o streamer pode reclamar direitos autorais.
- Caminho oficial que existe: [Get Clips Download](https://discuss.dev.twitch.com/t/get-clips-download-twitch-api-endpoint-now-available-in-open-beta/64334) (beta aberta desde 09/2025), baixa clipes **com autorização do dono do canal ou de um editor dele**, junto com a criação de clipes pela API. Os clipes são curtos (até cerca de 60 s) e só valem para canais que autorizam.

**Recomendação:** não abrir ao público pagante antes de (1) advogado opinar, (2) pedir permissão escrita à Twitch ou (3) mudar o produto para canais autorizados pela API oficial.

## 1. Leis e privacidade

| Tema | O que fazer |
|---|---|
| **LGPD** | Política de privacidade em linguagem simples (quais dados, para quê, base legal, por quanto tempo, com quem compartilha, direitos), canal de contato, exclusão e exportação dos dados. Empresa pequena costuma ser dispensada de nomear encarregado, mas precisa do canal (Resolução CD/ANPD 2/2022, confirmar). Vazamento relevante: avisar ANPD e pessoas em poucos dias úteis (Resolução 15/2024, confirmar o prazo). |
| **Cookies** | Hoje só há cookie de login (necessário): basta informar na política. Se colocar analytics ou anúncios, banner com recusa. |
| **Consumidor** ([Decreto 7.962/2013](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm)) | No site: nome/razão social, CNPJ ou CPF, endereço e e-mail; preço e condições claros; atendimento com resposta em até 5 dias; **7 dias de arrependimento** (CDC art. 49) com reembolso; cancelar a assinatura tão fácil quanto assinar. |
| **Marco Civil** | Guardar registros de acesso (data, hora, IP) por 6 meses, protegidos (art. 15). |
| **Conteúdo de terceiros** | O [STF em 06/2025](https://noticias.stf.jus.br/postsnoticias/stf-define-parametros-para-responsabilizacao-de-plataformas-por-conteudos-de-terceiros/) ampliou a responsabilidade de plataformas após notificação. Criar página "Remover conteúdo", responder rápido e poder apagar corte e bloquear conta (é a Tarefa 22, adiada). Direitos autorais (música, imagem) são do usuário nos termos, mas isso não elimina a obrigação de agir. |
| **ECA Digital** ([Lei 15.211/2025](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm), em vigor desde 17/03/2026) | Vale para serviço que menores provavelmente acessam; a Twitch aceita a partir de 13 anos. Exige proteção por padrão e, em serviços impróprios a menores, verificação de idade que não seja só autodeclaração; multas altas. Começar exigindo 18+ nos termos para assinar e **perguntar ao advogado** se basta. |
| **Marca** | Pesquisar e registrar "ALXclips" no INPI. Não usar a marca da Twitch como se fosse parceria; escrever "não afiliado à Twitch". |
| **Licenças** | Manter os avisos do OpenReel (MIT), ffmpeg, Piper (GPL, usado como programa separado), Kokoro (Apache) e conferir a licença de cada voz e modelo numa página "Créditos". |

## 2. Empresa e impostos

- Desenvolvimento de software [não entra no MEI](https://meibrasilassessoria.com.br/blog/programador-desenvolvedor-pode-ser-mei-2026/); o normal é **ME no Simples Nacional**. Contador define a atividade (CNAE) e o imposto.
- ME/EPP do Simples emitem [NFS-e pelo emissor nacional](https://www.gov.br/nfse/pt-br/noticias/nfs-e-informa-diretrizes-sobre-a-obrigatoriedade-da-emissao-da-nfs-e-nacional-para-optantes-do-simples-nacional) desde 01/11/2026.
- Custo novo a prever no preço: contador e impostos.

## 3. Pagamentos

| Opção | Taxas publicadas (conferir no site) | Observação |
|---|---|---|
| **Pix manual** (começo) | sem taxa de gateway | Você confere e libera no admin. Bom para os primeiros 10 a 20 clientes. |
| **Asaas** (recomendado depois) | Pix cerca de R$ 0,49, cartão cerca de 2,99% (fonte de terceiros) | Assinatura por API que [já oferece Pix Automático](https://docs.asaas.com/docs/oferta-autom%C3%A1tica-de-pix-autom%C3%A1tico-em-assinaturas-via-api). |
| Mercado Pago | Pix 0,99%; cartão 3,98% (30 dias) a 4,98% (na hora) | Recorrência mais simples. |
| Stripe | cartão 3,99% + R$ 0,39; Pix 1,19% por convite | Melhor documentação. |

Regras: nunca guardar dados de cartão (checkout do gateway); liberar plano só pelo **webhook assinado** do gateway, nunca pelo navegador; webhook repetido não pode liberar duas vezes; tratar atraso, estorno e cancelamento.

## 4. Impedir que repitam o teste

O login é **só pela Twitch** (conta do Google nova não entra), mas conta da Twitch também é grátis. Camadas, da mais barata à mais forte:

1. Um teste por ID da Twitch, guardado mesmo se a conta for excluída (só um código embaralhado do ID; declarar na política como prevenção a fraude).
2. Exigir **e-mail verificado** da Twitch (permissão `user:read:email`, a [API só devolve e-mail verificado](https://dev.twitch.tv/docs/api/reference/users/)).
3. Exigir conta Twitch com **mais de 30 dias** (`created_at`).
4. **Um teste por canal monitorado:** conta nova não ganha 10 h para o mesmo canal.
5. Um e-mail = um teste (normalizando `+` e pontos).
6. Sinais para revisão, sem banir sozinho: mesmo IP ou mesmo navegador em várias contas, muitos cadastros em pouco tempo. [Turnstile](https://www.cloudflare.com/products/turnstile/) (grátis) só barra robô, não pessoa repetida.
7. Se o abuso continuar: Pix de R$ 1 devolvido ou telefone verificado (mais atrito e mais dados pela LGPD). Evitar CPF no começo.

## 5. Segurança

**Já existe:** cookie `HttpOnly`, `SameSite=Lax` e `Secure` em produção; `state` no login; tokens da Twitch cifrados; arquivo conferido por dono; limite de upload; segredos fora do git; livro de créditos que não se edita.

**Falta (não encontrei no código):**
- Cabeçalhos de segurança (HSTS, CSP, `X-Content-Type-Options`, proteção contra iframe de fora).
- Limite de pedidos por usuário e IP (login, upload, voz, exportação). A Voz IA gasta CPU sem cobrar.
- Termos com aceite registrado (as colunas existem no banco, sem uso), exclusão de conta e exportação de dados.
- Isolar o ffmpeg que processa arquivo enviado (usuário sem privilégio, limite de tempo e memória, conferir o conteúdo real).

**Na VPS:** HTTPS; firewall só com 80/443 e SSH por chave; banco, Redis e S3 **fechados para a internet** e com senhas novas (as do `.env.example` são de desenvolvimento); modo produção (`next build`); backup diário **fora** do servidor e restauração testada; atualizações automáticas; alerta se o site ou o worker cair; logs sem tokens; verificação em duas etapas em GitHub, Twitch, VPS, domínio, e-mail e gateway; `pnpm audit` antes de publicar; plano de incidente de uma página.

## 6. Páginas (abas) que faltam

- **Públicas:** Início, Planos e preços, Termos de uso, Privacidade, Cancelamento e reembolso, Remover conteúdo, Contato/Ajuda (perguntas frequentes), Créditos e licenças. Rodapé com CNPJ e e-mail.
- **Logado:** Assinatura (plano, uso, faturas, cancelar), Minha conta (baixar dados, excluir), aviso de limite do teste.
- **Admin:** assinaturas e pagamentos, pedidos de remoção, contas suspeitas.
- **Por trás:** domínio, e-mail de suporte e e-mails automáticos (boas-vindas, teste acabando, pagamento), app da Twitch com endereço de produção.

## 7. Lista de tarefas, em ordem

### Você, sem gastar pontos (pode começar já)
1. Conversar com advogado sobre a Twitch (item 0), termos e ECA Digital.
2. Conversar com contador: abrir ME, imposto e nota.
3. Registrar domínio; criar e-mails de suporte e privacidade.
4. Ligar verificação em duas etapas em tudo e deixar o repositório privado.
5. Criar conta no Asaas (ou Mercado Pago).
6. Chamar 5 a 10 clipadores para o beta, de preferência com autorização do streamer.

### Eu, depois do reset (sábado 28/11, 23h)
| # | Tarefa | Tamanho |
|---|---|---|
| 1 | Plano de teste: 1 monitor, 10 h no total, 7 dias, 50 créditos | M |
| 2 | Anti-abuso: camadas 1 a 5 | M |
| 3 | Segurança: cabeçalhos, limite de pedidos, ffmpeg | M |
| 4 | Revisão de código no escopo curto (dinheiro, rotas, exclusão, gravador) | M |
| 5 | Páginas públicas, termos com aceite, rascunho dos textos para o advogado | M |
| 6 | Minha conta (excluir e baixar dados) e Remover conteúdo | M |
| 7 | Mensagem de erro da exportação dizendo qual arquivo falta | P |
| 8 | Guia de deploy e publicação na VPS (escolhida em 26/11: StayCloud 4 vCPU, 8 GB, 100 GB, Ubuntu; conferir se já foi contratada) | G |
| 9 | Pix manual no admin; depois Asaas com webhook | P, depois G |
| 10 | Fluxo oficial da Twitch (canais autorizados), **se** for a decisão do item 0 | G |
| 11 | Painel de saúde no admin (site, worker, tempo real, banco, disco, tarefas e monitores com erro) e reparo automático só com ações seguras (religar serviço, repetir tarefa; nunca apaga dados nem muda código). Se não resolver, grava um relatório do erro, do que tentou e do que não deu, sem senhas nem tokens, para o Claude ler (pedido do dono, 26/11) | G |

| # | Tarefa extra | Tamanho |
|---|---|---|
| 12 | Planos pagos da seção 8 (fazer antes da tarefa 9): limites por plano, Voz IA cobrando créditos, 30 fps e ferramentas bloqueadas no Starter, promoção de lançamento | G |

O item 10 sobe para o começo da fila se o advogado disser que o modo B não pode.

## 8. Planos e preços (decididos pelo dono em 26/11/2026, ainda não implementados)

| | Starter | Pro | Editor | Studio |
|---|---|---|---|---|
| Preço por mês | R$ 29,90 | R$ 69,90 | R$ 119,90 | R$ 199,90 |
| Promoção de lançamento (-20%) | R$ 23,90 | R$ 55,90 | R$ 95,90 | R$ 159,90 |
| Monitores ao mesmo tempo | 2 | 3 | 4 | 5 |
| Horas monitoradas por mês (somadas entre os monitores) | 30 | 80 | 160 | 300 |
| Créditos por mês | 150 | 400 | 900 | 1.800 |
| Armazenamento | 3 GB | 7 GB | 12 GB | 20 GB |
| Exportação em 1080p | 30 fps | até 60 fps | até 60 fps | até 60 fps |
| Cortar com IA | silêncio e legendas | tudo | tudo | tudo |
| Voz IA (1 crédito a cada 100 letras) | sim | sim | sim | sim |
| Vídeo com IA | em breve | em breve | em breve | em breve |

- **Promoção:** 20% nos 3 primeiros meses, para os 5 primeiros assinantes no total, na semana de lançamento. A página mostra as condições e o preço depois dela.
- **10 monitores:** só "em breve" (a VPS prevista aguenta uns 10 a 12 simultâneos, somando todos os clientes; estimativa).
- **Teste grátis:** 1 monitor, 10 h no total, 7 dias, 50 créditos.
- **Vídeo com IA:** quando existir e tiver API, os valores são revistos.
- **Conta:** custo fixo previsto de R$ 264/mês, sem contador; 2 Starter + 2 Pro + 1 Editor rendem cerca de R$ 284 (com a promoção, cerca de R$ 227), já tirando 11% de taxas e imposto.
