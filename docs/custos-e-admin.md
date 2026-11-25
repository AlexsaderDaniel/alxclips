# Custos e painel administrativo

## Custo por unidade

Vídeo gerado por IA custa dezenas a centenas de vezes mais que a narração do mesmo tamanho (US$ 60 a 141 contra US$ 0,40 a 1,00 por 10 minutos), então não pode ser ilimitado em nenhum plano. Preços de lista em 23/11/2026, antes de descontos; as fontes divergem em alguns valores, por isso há faixas.

| Serviço | Preço de lista | Exemplo de custo | Fonte |
| --- | --- | --- | --- |
| Voz: ElevenLabs | US$ 0,04 a 0,10 por mil caracteres, conforme o modelo | narração de 10 min (cerca de 10 mil caracteres, estimativa do fornecedor): US$ 0,40 a 1,00 | [aipricing.guru](https://www.aipricing.guru/ai-voice-tts-api-pricing/), [benchlm](https://benchlm.ai/elevenlabs/pricing) |
| Voz: Gemini TTS | cobrado por token de áudio; estimativa de US$ 12 a 33 por milhão de caracteres | mesma narração de 10 min: US$ 0,12 a 0,33 | [texttolab](https://texttolab.com/blog/elevenlabs-pricing), [orcarouter](https://www.orcarouter.ai/blog/gemini-3-8-tts-vs-elevenlabs) |
| Voz: Google Cloud TTS | US$ 4 (padrão), 16 (Neural2) ou 30 (Chirp 3 HD) por milhão de caracteres | mesma narração: US$ 0,04 a 0,30 | [aipricing.guru](https://www.aipricing.guru/ai-voice-tts-api-pricing/) |
| Vídeo por IA | US$ 0,10 por segundo (Gemini Omni Flash 1.1, 720p) a US$ 0,235 (Kling 4.0, 1080p) | vídeo de 10 min todo gerado: US$ 60 a 141 | [Runway Dev](https://dev.runway.com/learn/ai-video-api-pricing) |
| Transcrição, imagem por IA, VPS, armazenamento | não cotado ainda | a cotar antes da fase 2 | — |

Os exemplos são contas minhas a partir dos preços de lista. O custo do monitoramento só por chat não depende de API paga; seu custo é o do servidor, ainda não cotado.

## Modelo de créditos e preço

Cobrar por créditos, com franquia de monitoramento no plano, protege a margem porque o custo de cada ação é conhecido antes de executar. A estrutura é proposta minha; os valores em reais dependem das perguntas em aberto do PRD.

- **Crédito como moeda única.** Cada ação tem preço em créditos igual ao custo real do provedor mais a margem, dividido pelo valor do crédito. O usuário vê a estimativa antes de confirmar.
- **Monitoramento por horas.** O plano inclui horas de live monitorada e monitoramentos simultâneos; o excedente consome créditos. Como o monitoramento por chat não usa API paga, é a parte de menor custo variável do produto.
- **Voz por mil caracteres, vídeo por segundo.** Vídeo por IA nunca entra como ilimitado.
- **Referência de mercado.** O CapCut Pro custa US$ 19,99 por mês e inclui 1.200 créditos de IA ([análise do CapCut AI](https://fluxnote.io/guides/capcut-ai-video-generator-review)); o cliente vai comparar com isso, então o plano de entrada precisa vender monitoramento, que o CapCut não tem.
- **Proteções.** Estimativa antes de gerar, limite diário por cliente, pausa automática ao estourar o saldo e devolução dos créditos quando o provedor falha.
- **Margem.** O multiplicador mínimo por ação é definido antes do lançamento e ajustado com os custos reais medidos no beta.

## Painel administrativo

O painel responde a uma pergunta por tela: quanto entrou, quanto já gastei, quanto vou pagar e quem está dando prejuízo. Tudo é lido do livro de custos e dos pagamentos, sem planilha manual.

| Tela | O que mostra | Fonte |
| --- | --- | --- |
| Financeiro | receita, custo e margem (tudo em R$) com a comparação com o mês anterior; **Despesas**: as fixas que se repetem todo mês (nome, dia de pagamento, valor em R$, "ainda não definido"; editáveis na linha, excluir e adicionar) e o que é calculado sozinho pelo uso (gasto até agora e previsão por provedor); gráfico de receita e custo dos últimos 6 meses (passar o mouse mostra a margem; clicar abre o mês). Troca de mês pelas setas (`?mes=AAAA-MM`). Mudar o valor de uma despesa vale a partir do mês visto (os meses passados não mudam); excluir a encerra no mês anterior (ou apaga, se ela começou nesse mês). Substitui as antigas "Visão do mês" e "A pagar" (as rotas antigas redirecionam) | pagamentos, `cost_events`, `recurring_costs` (a tabela antiga `fixed_costs`, por mês e em US$, continua somando) |
| Uso por cliente | custo e receita por cliente, maiores consumidores e clientes com margem negativa | `cost_events`, `credit_ledger` |
| Monitores ao vivo | lives monitoradas agora, saúde dos workers, cortes por hora e falhas | `monitors`, `moments` |
| Jobs e filas | renders e chamadas de IA pendentes, falhas e tentativas | `jobs` |
| Usuários e créditos | ajustar créditos, suspender conta, ver histórico | `users`, `credit_ledger` |
| Alertas e limites | limite mensal por provedor e por cliente; notificação e pausa automática ao estourar | `cost_events` |

Regra importante: o livro de custos calcula com o preço de lista de cada provedor, então o painel mostra uma estimativa. Uma vez por mês, o valor deve ser conferido com a fatura real de cada fornecedor, e a diferença registrada.
