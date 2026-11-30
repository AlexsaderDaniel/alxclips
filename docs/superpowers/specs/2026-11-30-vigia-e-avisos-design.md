# Vigia e avisos ao dono (fase 1)

30/11/2026. Aprovado pelo dono em 30/11/2026 ("pode fazer"), com o relatório para o Claude trazido para esta fase.

## Para quê
O dono quer saber por e-mail quando algo grave quebra, inclusive se o servidor morrer ou um backup falhar, e conseguir reerguer tudo.

**Dá certo se:** um problema grave vira um e-mail em cerca de 10 a 20 minutos, sem encher a caixa de entrada.

**Fases:** 1. avisos, relatório para o Claude e desastre (este documento); 2. reparo automático com receitas fixas (sem IA), só para o que se mostrar repetido; 3. segurança e abuso (só avisa, o dono decide). As fases 2 e 3 terão desenho próprio.

**Não pode acontecer:** o vigia morrer junto com o que vigia; avisos gastarem a cota dos e-mails de cadastro; aviso com chave, senha, e-mail ou dado de usuário.

**Fora desta fase:** reparo automático, detecção de invasão e de abuso, Telegram, tela nova no admin, aviso de venda.

## Formas consideradas
| Forma | Troca | Decisão |
|---|---|---|
| Vigia dentro do worker | Pouco código; morre junto com o worker e com o servidor | não |
| Só um serviço de fora olhando o site | Nada no servidor; não vê banco, disco nem backup | não |
| **Vigia separado no servidor + serviço de fora que cobra sinal de vida** | Duas peças; cobre problema interno e servidor morto | **escolhida** (recomendação aceita; o dono escolheu o canal: e-mail) |

## Como funciona

### Vigia no servidor
- Roda sozinho a cada 5 minutos (agendado no sistema, como a cópia do banco), separado do site e do worker.
- Usa as mesmas checagens da tela Saúde (`apps/web/lib/health.ts`): worker, tempo real, banco, fila, armazenamento, Mercado Pago, disco, memória e idade da cópia do banco. Acrescenta: o endereço público do site responde com certificado válido (e avisa 14 dias antes de vencer), e monitor marcado como gravando sem sinal de vida há mais de 10 minutos.
- Conta como problema: "parado" em qualquer item; "atenção" só em disco, memória e cópia do banco.

### Regras do aviso
- Só depois de 2 conferências seguidas com problema.
- Um e-mail quando quebra (juntando o que quebrou junto), um lembrete a cada 12 horas enquanto durar e um quando volta.
- No máximo 10 e-mails por dia (o Resend grátis tem 100 por dia, contando enviados e recebidos, e eles servem também ao cadastro).
- Resumo toda segunda às 9h: "tudo em ordem" ou o que está pendente.
- O texto diz o que parou, desde quando e o que fazer primeiro.
- Destino: `ALERT_EMAIL` no `.env` do servidor, escolhido pelo dono. Nunca vai para o repositório. Ele grava pelo PC com `configurar-vigia.cmd`, sem abrir o arquivo.
- Se o envio falhar, o vigia avisa o serviço de fora, que manda o e-mail por conta própria.

### Relatório para o Claude
- Vai anexado ao e-mail quando um problema novo é confirmado (e fica guardado no servidor, os últimos 20).
- Traz o que parou, todas as checagens, o estado da máquina e as últimas linhas de erro dos serviços.
- Antes de sair, tira chaves, senhas, e-mails, endereços IP, nomes de canais e identificadores. Só lê: não muda nada no servidor.

### Vigia de fora (Healthchecks.io, plano grátis)
- Conta criada pelo dono. Ele recebe dois endereços de sinal.
- **Servidor:** o vigia manda sinal a cada rodada. Sem sinal por 15 minutos, o Healthchecks avisa (servidor morto, sem rede ou vigia parado).
- **Backup do PC:** `backup-diario.ps1` manda "certo" ou "falhou" ao terminar. Falhou, avisa na hora; sem sinal por 3 dias (o PC pode ficar desligado), também.
- O sinal não leva dado nenhum além de "certo" ou "falhou". Sem os endereços configurados, o resto funciona igual.

### Desastre
- O backup do PC passa a levar também o `.env` do servidor, **cifrado com a mesma senha**, no PC e no Drive, pelos mesmos 14 dias. Ele nunca fica salvo aberto em lugar nenhum fora do servidor.
- `docs/reerguer-servidor.md`: passo a passo para montar um servidor novo, voltar `.env` e banco, apontar o domínio e conferir. Diz o que se perde: os vídeos, e o que mudou depois da última cópia.

## Testes e publicação
- Testes automáticos com checagens e envio de mentira: cada regra do aviso, o limite diário, o texto sem segredos, o envio que falha.
- No PC: o backup com o `.env` de teste abre de volta; nada fica aberto no disco.
- Ao publicar, com aval do dono: um e-mail de teste, e parar o tempo real por alguns minutos para ver o aviso e o "voltou".
- O passo a passo de reerguer é conferido por leitura; ensaiá-lo num servidor novo fica para o dono decidir (tem custo).

## Limites
Um defeito que não aparece em nenhuma checagem não gera aviso. Se o Resend e o Healthchecks caírem juntos, nada chega.

## Fica com quem programa
Onde mora o código, como o vigia guarda o que já avisou, os textos e o agendamento.
