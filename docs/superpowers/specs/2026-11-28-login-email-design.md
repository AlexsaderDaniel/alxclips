# Conta com e-mail e senha: desenho

Data: 28/11/2026, revisto em 29/11. Estado: aprovado pelo dono em 29/11.

"(dono)" = decidido por ele. O resto é proposta do Claude e vale se o desenho for aprovado.

## Por quê

O dono quer que a pessoa **se cadastre com e-mail** ao entrar no site e **conecte a Twitch para usar os monitores**, com o site protegido (limite de tentativas e captcha) e sem o teste grátis ser repetido com e-mails novos.

## Objetivos

- Conta nova com e-mail, senha e o nome que a pessoa quiser (dono); recuperar a senha.
- Monitores só com a Twitch conectada (dono).
- Twitch com **menos de 60 dias** não é aceita, e a mensagem não diz o prazo (dono).
- Quem já tem conta pela Twitch continua entrando como hoje.
- Captcha (Cloudflare Turnstile) e limite de tentativas.

## Fora deste trabalho

- Quem já usa pela Twitch ganhar e-mail e senha na mesma conta.
- Juntar duas contas, desconectar a Twitch, apagar a conta, trocar e-mail ou nome.
- Telefone, Pix de R$ 1 ou outra barreira contra quem tem várias Twitch antigas.
- Termos de uso, limite de pedidos no site todo, backup e auditoria.

## Caminhos considerados

| Caminho | A favor | Contra |
|---|---|---|
| **Código próprio sobre a sessão atual** (proposto) | sem dependência nova; reaproveita cookie, Postgres e rotas | a segurança é nossa responsabilidade: precisa de testes |
| Biblioteca de login (Better Auth, Auth.js) | partes prontas e revisadas | troca a sessão do site e do tempo real; dependência grande |
| Serviço externo (Clerk, Supabase Auth) | pouco código | contas ficam fora; custo ao crescer; migrar as atuais |

Os e-mails saem pelo **Resend** (dono), atrás de uma função única para poder trocar.

## Telas

A página inicial continua sendo a única entrada. Nela: **Criar conta**, **Entrar** e, menor, **Entrar com Twitch (para quem já tem conta)**.

1. **/entrar**: e-mail, senha, captcha, "Entrar"; links "Criar conta" e "Esqueci a senha". O antigo `/login` segue indo para a inicial.
2. **/criar-conta** e **/esqueci-senha**: só e-mail e captcha. Resposta sempre igual: "Se estiver tudo certo, enviamos um link para o seu e-mail".
3. **/senha?token=…** (aberta pelo link): conta nova escolhe **nome** e senha (duas vezes) e marca **"Li e aceito os termos de uso e a política de privacidade"** (dono), com links; sem marcar, a conta não é criada. Quem já tem conta só troca a senha. Salva e já entra.

A senha é escolhida **depois** do link: no primeiro formulário, um estranho poderia cadastrar o e-mail de outra pessoa com uma senha dele.

## Quem pode criar conta

- **Cadastro aberto** (dono): qualquer e-mail. A lista `CONVIDADOS` deixa de existir.
- "Entrar com Twitch" sem conta existente volta para a inicial: "Crie sua conta com e-mail e depois conecte a Twitch". Exceção: os IDs de administrador, para uma instalação nova ter o primeiro admin.

## Conectar a Twitch

- Monitor sem Twitch: aviso com o botão **Conectar Twitch** (mesmo OAuth, escopo `user:read:chat`, pedido amarrado à sessão; propósito novo, separado do `connect` de clipes).
- Idade: `created_at` do Get Users (o `getSelf` passa a devolver). Menos de 60 dias, ou sem data: nada é salvo e aparece "Sua conta da Twitch é muito nova para ser conectada. Tente de novo mais tarde." O número fica numa constante no servidor e não aparece em tela, resposta ou política. Vale também para quem ganhou plano do admin.
- Twitch que já é de outra conta: recusa com "Essa Twitch já está ligada a outra conta". Nunca junta contas sozinho.
- Depois de conectar, "Entrar com Twitch" cai nessa mesma conta.

## Teste grátis

- Conta nova por e-mail nasce no plano `teste` **sem ter começado** (`plan_started_at` vazio, `plan_ends_at` = agora): os bloqueios de plano encerrado já impedem monitor, exportação e Voz IA. O envio de arquivos hoje só confere o armazenamento: passa a recusar plano encerrado também (vale ainda para teste vencido).
- A tela mostra "Conecte sua Twitch para começar o teste", e não "teste encerrado".
- Na primeira conexão aceita, se o teste nunca começou: 7 dias a partir dali, com os créditos. Plano dado pelo admin não é mexido.
- Um teste por Twitch: cada Twitch pertence a uma conta só, então um e-mail novo não repete o teste com a mesma Twitch. Quando existir "apagar conta", será preciso guardar um código embaralhado do ID.
- Limite conhecido (aceito): outro e-mail com outra Twitch antiga ganha novo teste.

## Regras de segurança

- **Nome:** 2 a 40 caracteres, sem espaços nas pontas, pode repetir.
- **Senha:** 8 a 200 caracteres; `scrypt` do Node (N=2^15, r=8, p=3, sal aleatório), com os parâmetros guardados junto.
- **Link:** 32 bytes aleatórios; no banco só o SHA-256; vale 1 hora; uso único; pedir outro invalida o anterior. A página só age no envio do formulário.
- **Erro de login:** sempre "E-mail ou senha incorretos", com o mesmo tempo de resposta exista ou não a conta.
- **E-mail:** sem espaços e em minúsculas; um por conta.
- **Limites** (janela deslizante no Postgres):
  - login errado: 5 por e-mail+IP e 20 por IP a cada 15 min; 20 por e-mail por hora;
  - pedido de link: 5 por IP e 3 por e-mail por hora.
  - IP: o último valor de `X-Forwarded-For` (escrito pelo Caddy; o site só escuta em 127.0.0.1).
- **Captcha:** conferido no servidor em entrar, criar conta e esqueci a senha. Se a Cloudflare não responder, recusa.
- **Trocar a senha** derruba as sessões antigas (`users.session_version` no cookie, conferida no site e no tempo real). A conferência também recusa conta suspensa.
- **Suspensa:** não entra e não recebe sessão.
- **Endereço do link:** a origem de `WEB_REDIRECT_URI`, nunca o cabeçalho `Host`.
- Cookies atuais (sem versão) valem como versão 0: ninguém é deslogado na publicação.
- Linhas de `auth_tokens` e `auth_attempts` com mais de 1 dia são apagadas quando entra uma nova.

## Banco (migração 019)

- `users.twitch_user_id` e `twitch_login` passam a aceitar vazio.
- Novas colunas: `display_name`, `password_hash`, `session_version` (padrão 0). `email`, `terms_version` e `terms_accepted_at` já existem; o aceite grava a versão e a hora.
- Índice único em `lower(email)`; regra: toda conta tem Twitch ou e-mail.
- Tabelas `auth_tokens` (hash, e-mail, validade, usado em) e `auth_attempts` (chave, instante).

## O que muda junto

- Topo do app e admin mostram o nome; sem ele, o login da Twitch.
- Sai tudo do cadastro fechado: `CONVIDADOS` (config, `auth.ts`, `.env`), o selo "Em testes · só convidados", o erro `?erro=fechado` e os testes dele.
- Textos que ficam falsos: "Sem formulário, sem senha", "Entre com a Twitch para continuar" (e `test/landing.test.ts`).
- Política de privacidade (já publicada): e-mail, nome, senha embaralhada, IP das tentativas (1 dia), Resend e Cloudflare; data nova e `test/privacy.test.ts`.
- Testes e o fluxo completo (`e2e:full`) que criam conta pela Twitch.
- `.env.example` e `CLAUDE.md`: `RESEND_API_KEY`, `MAIL_FROM`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`.
- Sem as chaves em produção, as telas por e-mail ficam escondidas e as rotas recusam: quem já usa segue entrando, mas ninguém novo entra até configurar. No PC, sem Resend o link aparece no terminal, e o captcha usa as chaves de teste da Cloudflare.

## O que o dono faz

1. Criar a conta no Resend, adicionar `alxclips.online` e copiar os registros para o DNS.
2. Criar o widget Turnstile na Cloudflare para `alxclips.online`.
3. Colar as chaves no `.env` da VPS (ele mesmo; não mandar pela conversa).

## Testes

Escritos antes do código: senha (confere e recusa), link (vencido, usado, trocado), limites, captcha recusado, mesma resposta para e-mail existente ou não, sessão derrubada após troca, Twitch nova demais (59 e 60 dias, sem data), Twitch já usada, teste que começa uma vez só, conta sem Twitch bloqueada, "Entrar com Twitch" sem conta.

## Riscos

- Com o cadastro aberto, estranhos usam o servidor antes de existirem backup, termos de uso e limite de pedidos no site todo.
- Resend grátis: 100 e-mails por dia; passado disso, ninguém cria conta nem recupera a senha até o dia seguinte.
- Publicar mexe no banco e em texto legal: combinar com o dono antes.

## A cargo de quem implementar

Nomes de arquivos e rotas, aparência das telas (seguir os tokens do site) e o texto do e-mail.
