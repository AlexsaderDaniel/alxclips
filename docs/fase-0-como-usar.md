# Fase 0: como usar (local)

A Fase 0 mede se a detecção por chat acerta. Roda no seu PC, sem VPS, sem vídeo e sem API paga.

## 1. Uma vez só

1. **Registre um aplicativo da Twitch** em https://dev.twitch.tv/console (Register Your Application):
   - **OAuth Redirect URL:** `http://localhost:3939/callback`
   - **Client Type:** **Confidential** (refresh tokens de clientes *Public* expiram em 30 dias, conforme a documentação).
   - Copie o **Client ID** e gere o **Client Secret**.
2. Copie `.env.example` para `.env` e preencha `TWITCH_CLIENT_ID` e `TWITCH_CLIENT_SECRET`.
3. Gere a chave que cifra seus tokens e cole em `TOKEN_ENC_KEY`:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. Suba o banco e crie as tabelas:
   ```powershell
   pnpm install
   pnpm db:up
   pnpm db:migrate
   ```
5. Conecte sua conta (abre o navegador, escopo só de leitura de chat):
   ```powershell
   pnpm phase0 login
   ```

## 2. A cada live

```powershell
pnpm phase0 watch <canal>          # deixe rodando a live toda; Ctrl+C encerra e grava
pnpm phase0 monitors               # lista as observações e o id de cada uma
pnpm phase0 report <monitorId>     # gera reports/report-<id>.csv com links do VOD
```

Abra o CSV, assista pelo link (cada um cai no minuto do pico) e preencha a coluna `veredito` com `s` (eu cortaria) ou `n` (descartaria). Depois:

```powershell
pnpm phase0 verdicts reports\report-<id>.csv
pnpm phase0 stats <monitorId> [<outro monitorId> ...]
```

O `stats` mostra a taxa de aprovação. A Fase 0 passa com **50% ou mais** e **pelo menos 20 momentos decididos**.

## Observações

- O VOD só existe depois que a live termina (e se o canal mantém VODs). Gere o relatório depois.
- Nada de texto de mensagem é gravado: só contagens por janela de 5 s.
- Se a taxa ficar abaixo de 50%, ajuste os pesos em `packages/scoring/src/score.ts` (os testes acompanham) e observe de novo.
- Limitação conhecida: o token só é renovado por tempo (5 min antes de expirar); se a Twitch o revogar no meio da live, rode `pnpm phase0 login` de novo.
