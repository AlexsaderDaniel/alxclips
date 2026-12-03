# Revisão de segurança do site (apps/web): como retomar

Este documento é para quem for continuar a revisão de segurança do ALXclips em outra conta ou sessão.

## Situação

- Uma varredura de `apps/web` foi feita em 29/11/2026 e falhou por limite de uso. Não houve achados confirmados.
- Uma segunda varredura, em 01/12/2026, foi parada pelo dono em 281 de 291 agentes iniciados. Os resultados parciais **não foram verificados** e **não são achados**. Não os trate como falhas confirmadas.
- O histórico daquelas execuções fica só na conta original (pasta de projetos do Claude Code) e não está neste repositório. Ele não pode ser retomado em outra conta.
- Por isso, a revisão precisa começar do zero, com uma varredura nova.
- Em 03/12/2026 as pastas `CLAUDE-SECURITY-*` dessas duas varreduras foram apagadas do PC (eram só trechos do código; não guardavam achados) e os seis ajustes de segurança que vieram de uma revisão externa entraram no `main` (commit `b449cd9`: guarda das páginas de admin, limite do corpo ao salvar projeto, exportação numa conexão só com tempo limite, recheck de sessão no tempo real, limite de pedidos com o caminho decodificado e cota atômica ao juntar cortes). Não são achados da varredura do plugin.
- Daqui para a frente, todo commit passa por revisão de código e de segurança antes de subir (regra no `CLAUDE.md`); esta varredura ampla continua pendente para `apps/worker`, `packages/*` e `scripts/`.

## Como começar

1. Atualize o repositório e confirme o commit que será revisado:

   ```
   git pull
   git rev-parse --short HEAD
   ```

   Anote esse commit no início da revisão.

2. Deixe a árvore de trabalho limpa. A pasta `.claude/` que aparece como não rastreada atrapalha: o plugin marca a varredura como "suja" e não oferece correções. Se ela não for sua, não a apague; apenas não a adicione ao commit.

3. Abra o Claude Code na pasta do projeto e digite `/claude-security`.

4. Escolha:
   - **Escopo:** `apps/web` (cerca de 300 arquivos). É a parte exposta à internet.
   - **Esforço:** `medium`.
   - **Contexto:** "Use the scanned folder's docs". Os documentos que a varredura deve ler estão listados abaixo.

5. Confirme o início quando o plugin pedir. A varredura pode levar várias horas e usar muito uso da conta.

## Documentos de contexto

- `docs/arquitetura.md`
- `docs/superpowers/specs/2026-11-23-alxclips-design.md`
- `docs/superpowers/specs/2026-11-28-login-email-design.md`
- `docs/superpowers/specs/2026-11-29-limite-e-termos-design.md`
- `docs/superpowers/specs/2026-11-29-vertical-horizontal-design.md`
- `docs/custos-e-admin.md`
- `docs/riscos-e-roadmap.md`
- `docs/lancamento.md`
- `README.md`

## Pontos de atenção

- **Não comite a pasta da varredura** (`CLAUDE-SECURITY-*`). Ela contém trechos do código e fica protegida por um `.gitignore` próprio. Se for subir o relatório, faça isso à parte e com cuidado.
- **Credenciais:** o plugin substitui valores de credencial por `[REDACTED]`, mas confira os arquivos antes de compartilhar.
- **Uso:** o plano Pro tem limite de 5 horas e semanal. Pare se o semanal chegar perto de 80%.
- **Achados:** cada achado precisa passar pela verificação do plugin antes de ser tratado como real.
- **Depois da varredura:** o relatório sai na pasta `CLAUDE-SECURITY-<data>`. Use o `CLAUDE-SECURITY-RESULTS.md` como base e registre no próprio documento o commit revisado.

## Escopo que não foi revisado ainda

- `apps/worker`, `packages/*` e `scripts/` (só o site foi analisado).
- Configurações de servidor (Caddy, firewall, `.env` da VPS).
- Mudanças feitas depois do commit da última varredura.
