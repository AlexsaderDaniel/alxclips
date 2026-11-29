# Limite de pedidos e termos de uso: desenho

Data: 29/11/2026. Aprovado pelo dono em 29/11.

## Limite de pedidos

Por endereço IP, por minuto. Quem passar recebe 429 com "Muitos pedidos. Espere um minuto."

| Ação | Máximo |
|---|---|
| Entrar | 20 |
| Voz IA | 10 |
| Exportar | 10 |
| Enviar arquivo | 30 |
| Outras alterações | 120 |
| Abrir telas e vídeos pelo site | 600 |

Fora do alcance: ataque grande, tempo real (`/ws`), links diretos de vídeo e arquivos estáticos.

### Caminhos considerados

| Caminho | Troca |
|---|---|
| **Dentro do site, em memória** (escolhido) | simples, não mexe no servidor; a contagem zera ao reiniciar |
| No Caddy | barra antes, mas exige uma versão compilada à parte no servidor |
| No Redis | mantém a contagem ao reiniciar; mais código e pouco ganho com um servidor só |

## Termos de uso

Página `/termos`, com link ao lado da política de privacidade: só maiores de 18 anos; só conteúdo próprio ou com permissão, e a pessoa responde pelo que publica; o responsável pode remover conteúdo e suspender contas; prazos dos arquivos, planos e créditos; serviço em testes, sem garantia de ficar sempre no ar; sem vínculo com a Twitch; nome e e-mail de contato iguais aos da privacidade.

A caixa "Li e aceito" entra com o novo cadastro (`2026-11-28-login-email-design.md`). **O dono lê o texto antes de ir ao ar.** Não é parecer jurídico.
