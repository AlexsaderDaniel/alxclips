# Assinaturas com Mercado Pago (cartão, dentro do site)

30/11/2026. Aprovado pelo dono em 30/11/2026.

## Para quê
Hoje o plano pago é liberado à mão pelo admin. A pessoa passa a assinar sozinha na aba Planos, o Mercado Pago cobra todo mês e o plano é liberado, renovado ou encerrado sem ninguém mexer.

**Nunca pode acontecer:** cobrar sem liberar, liberar sem cobrança aprovada, cobrar duas vezes pelo mesmo mês, o número do cartão passar pelo nosso servidor.

**Fora desta versão:** Pix e boleto, plano anual, desconto proporcional na troca, nota fiscal, e-mails próprios sobre cobrança, aviso instantâneo (webhook), cupons, taxa do Mercado Pago no Financeiro (a receita aparece bruta).

## Formas consideradas
| Forma | Troca | Decisão |
|---|---|---|
| Pagar na página do Mercado Pago | Mais simples; a pessoa sai do site | não |
| **Formulário do Mercado Pago dentro do site** | Fica no site; carregamos o script deles e cuidamos mais da segurança | **escolhida pelo dono** |
| Links fixos por plano | Quase sem código; não identifica quem pagou | não |

Para saber se pagou: **o servidor pergunta à API do Mercado Pago** (decisão de quem desenhou). O webhook previsto em `docs/lancamento.md` fica para depois: a documentação deles se contradiz sobre webhooks de assinatura, e com poucos assinantes a consulta basta. Cobrança pendente é consultada a cada minuto; assinatura ativa, a cada hora (laço do worker). Entra webhook se a demora ou o volume incomodarem.

## Como funciona

### Assinar
1. Aba Planos: botão "Assinar" em cada plano ativo (Starter a Studio).
2. Abre o formulário de cartão do Mercado Pago (Card Payment Brick, 1 parcela), com captcha (Turnstile, o mesmo do login). O script deles só carrega quando o formulário abre.
3. O servidor recebe só o código temporário do cartão, o e-mail digitado e o plano. O preço vem do banco, nunca do navegador. Cria a assinatura já autorizada (`POST /preapproval`, `status: authorized`).
4. Abre a tela de confirmação ("Pagamento enviado!", com o Alxinho), que vira "Pagamento confirmado!" ou "não foi aprovado" sozinha enquanto estiver aberta; a aba Planos mostra "Processando pagamento". A primeira cobrança sai em cerca de 1 hora (o MP antes valida o cartão com um valor mínimo, devolvido).
5. **O plano só é liberado com a primeira cobrança aprovada.** O ciclo conta dessa data.
6. Primeira cobrança recusada: a assinatura é cancelada e a tela pede para tentar outro cartão.
7. Dá para cancelar enquanto processa: nada é liberado. Se a cobrança passar mesmo assim, vale o período pago, com o direito ao reembolso de 7 dias. **Exceção (revisão de 30/11):** se a pessoa manteve outra assinatura ativa ou um plano sem fim dado pelo admin, ou já tem uma assinatura mais nova, o plano não é trocado e o valor é devolvido sozinho.

### Renovar
- Cada cobrança aprovada paga um ciclo: o acesso e os créditos daquele ciclo vêm dela. Créditos do mês novo não entram antes da cobrança.
- Cobrança recusada: o plano continua por **3 dias** além do período pago, depois para (monitores, exportação e voz). O MP tenta de novo (até 4 vezes em 10 dias); se aprovar, volta. Depois de 3 mensalidades recusadas o MP cancela.

### Cancelar e reembolso
- "Cancelar assinatura" na aba Planos: vale até o fim do período pago, sem nova cobrança.
- Na **primeira assinatura da conta**, até **7 dias** da primeira cobrança: "Cancelar e receber o dinheiro de volta", reembolso total pela API e o plano acaba na hora. Outros casos: por e-mail, reembolso feito pelo dono no painel do MP.
- Reembolso ou contestação (chargeback) vistos na consulta encerram o plano na hora.
- Cancelamento feito pela pessoa dentro do Mercado Pago também vale.

### Trocar de plano
Assina o outro plano pelo valor cheio. Com a nova cobrança aprovada, a antiga é cancelada e o ciclo recomeça; se for recusada, nada muda. Sem desconto dos dias que sobraram, e a tela avisa antes. Depois de cancelar, o mesmo plano só pode ser assinado de novo quando o período pago acabar.

### Promoção de lançamento
Starter R$ 23,90, Pro R$ 55,90, Editor R$ 95,90, Studio R$ 159,90 nas 3 primeiras cobranças; depois o servidor sobe o valor para o preço cheio. 5 vagas no total (a vaga é reservada ao assinar e volta se a primeira cobrança falhar), só na primeira assinatura da conta, até a data em `LAUNCH_PROMO_UNTIL` no `.env` (sem a variável, sem promoção). A tela mostra o preço promocional, por quanto tempo e o preço depois.

### Quem pode
- Teste (em andamento, vencido ou não começado): pode assinar.
- Contas antigas (`beta`, `equipe`): não veem o botão.
- Quem tem plano pago dado à mão pelo admin pode assinar: o plano atual continua até a primeira cobrança aprovada, que recomeça o ciclo.
- Uma assinatura por conta (fora o instante da troca).

### Admin
- Com assinatura viva, o admin não troca o plano à mão; "cancelar" cancela também no Mercado Pago. Suspender a conta cancela a assinatura.
- `/admin/usuarios` mostra a situação da assinatura. Pagamentos entram em `payments` (`provider = 'mercadopago'`), sem duplicar, e aparecem no Financeiro; reembolsado deixa de contar.
- Saúde ganha a linha do Mercado Pago.

## Segurança e falhas
- Limite de 5 tentativas de assinar por conta por dia, além do limite por IP (barra quem testa cartão roubado).
- Cliques repetidos ou pedidos simultâneos não criam duas assinaturas.
- Chave de acesso e código do cartão nunca vão para log. Chave só no `.env`.
- Mercado Pago fora do ar ao assinar: mensagem clara, nada é liberado. Se não der para saber se a assinatura foi criada, o servidor procura antes de deixar tentar de novo; sem achar em 10 minutos libera a tentativa e continua procurando por 3 dias, para cancelar o que aparecer.
- Se o preço mudar entre abrir o formulário e enviar, nada é cobrado e a tela pede para conferir.
- Worker parado: nada é liberado nem renovado até voltar; passados os 3 dias, o plano para (falha para o lado fechado).
- Sem `MP_ACCESS_TOKEN` e `MP_PUBLIC_KEY`, a tela continua "Pagamento em breve".

## Textos
Termos (preço, renovação, cartão recusado, cancelamento, reembolso, troca, promoção), privacidade (Mercado Pago, o que ele recebe pelo formulário, cookies dele; não guardamos o cartão), tela Planos e página inicial. **O dono lê antes de ir ao ar.**

## Testes e publicação
- Testes automáticos com um Mercado Pago falso: cada caso acima, inclusive consulta repetida, cobrança adiantada ou atrasada e virada de mês.
- Teste no PC com chaves de teste e cartões de teste.
- Publicar só com o dono avisado (tem migração de banco e texto legal); chaves de produção postas por ele no `.env` da VPS; uma compra real com outra conta, depois cancelada e reembolsada.

## Conferido com a conta de teste (30/11/2026)
- As chaves do `.env` são de uma conta de teste (`/users/me` com a marca `test_user`).
- O código do cartão sai com a chave pública (cartões de teste de crédito e débito Elo); o formulário abre no site como "cartão de crédito ou débito", sem parcelas.
- O script do Mercado Pago só carrega quando o formulário abre; o nosso domínio não ganha cookie nem dado no navegador. Os quadros deles (Mercado Pago e Mercado Livre) podem ter cookies próprios, que não dá para ler daqui.
- Criar assinatura exige **comprador que seja usuário de teste de verdade**: e-mail comum responde "Both payer and collector must be real or test users" e um `@testuser.com` inventado, "User bad request".
- Cancelar uma assinatura que não existe responde erro e o site mostra "Nada mudou".

## Testado com o comprador de teste (30/11/2026)
Pelo código do site, contra o Mercado Pago, com os cartões de teste publicados:
- Criar assinatura autorizada: ok. A primeira cobrança saiu **aprovada em segundos** (a documentação fala em cerca de 1 hora; o texto da tela fica como está), e o plano foi liberado com os créditos.
- Débito Elo: ok. Cartão recusado (`OTHE`, `FUND`): a criação volta 400 `CC_VAL_433` e o site mostra "cartão recusado".
- Cancelar: ok (`cancelled`); cancelar de novo volta 400 e o site trata como cancelada. Mudar o valor: ok.
- Busca pela referência: funciona, mas a assinatura nova **demora a aparecer** (vazia no primeiro minuto), o que a procura por 3 dias cobre.
- Reembolso pela API: **recusado na conta de teste** (401 "Unauthorized use of live credentials"). O site avisou, cancelou a cobrança e manteve o plano pago. **Conferir na compra real, antes de anunciar o botão como certo.**
- Formulário preenchido pelo dono: ok, com a troca de plano (Pro substituído, Editor cobrado).
- Reembolso feito pelo dono no painel do vendedor: a consulta percebeu, o plano encerrou na hora, os créditos zeraram e o pagamento deixou de contar.

## A conferir
Reembolso pela API com a conta real; renovação do mês seguinte; divergência de e-mail entre o formulário e `payer_email` com conta real.

## Fica com quem programa
Tabelas, rotas, nomes, onde mora o código comum ao site e ao worker, e o desenho exato das telas (no padrão do site).
