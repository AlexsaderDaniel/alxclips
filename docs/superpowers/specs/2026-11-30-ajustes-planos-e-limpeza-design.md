# Ajustes, limites dos planos e limpeza dos arquivos

30/11/2026. Pedido do dono; desenho aprovado em 30/11/2026 ("pode fazer").

## Ajustes simples
- Admin: "Registrar pagamento" em reais ("29,90"); "Nota" virou "Motivo do ajuste" (fica só em `audit_log`); seta própria nas listas suspensas.
- Voz IA: 4000 letras (40 créditos); a voz pode levar até 5 minutos (na VPS parada, 4000 letras levaram 97 s na voz feminina e 12 s na masculina).
- Contato público: `contato@alxclips.online`.
- `baixar-backup.cmd`: cópia do banco feita na VPS e baixada para Downloads. Sem vídeos.
- Limite de tentativas no login: já existia; nada mudou.

## Planos
| | Canais | Gravando juntos | Armazenamento |
|---|---|---|---|
| Starter | 1 | 1 | 4 GB |
| Pro | 3 | 3 | 6 GB |
| Clipador (id `editor`) | 6 | 4 | 8 GB |
| Studio | 12 | 8 | 12 GB |
| Business (em breve) | 18 | 12 | 15 GB |

## Limpeza dos arquivos
Plano **pago** que terminou (cancelamento, reembolso, cartão recusado depois da tolerância, ou encerrado pelo admin): 3 dias depois do fim, apaga cortes, projetos, envios e exportados. Conta e pagamentos ficam. Teste grátis e contas antigas ficam de fora. A tela Planos e a confirmação do cancelamento avisam antes.

Formas consideradas: contar do clique em cancelar (apagaria arquivos de quem ainda tem tempo pago; recusada) ou do fim do plano (escolhida pelo dono).

Travas, porque apagar não tem volta:
- Nada é apagado com uma assinatura esperando a primeira cobrança.
- Com assinatura, só depois de o Mercado Pago **responder** uma consulta feita após o prazo (`subscriptions.synced_at`). Worker ou MP fora do ar adiam a limpeza.
- Só sai o que foi criado até o prazo; roda sob a mesma trava das assinaturas.

## Capacidade do servidor (teste de 30/11, 4 núcleos e 8 GB)
Gravando lives reais, sem passar pelo banco nem pelo armazenamento:

| Lives | Tempo | Perda | Processador (média) | Rede | Corte de 60 s + cópia leve |
|---|---|---|---|---|---|
| 8 | 150 s | nenhuma | 56% | 53 Mbit/s | 54 s + 31 s |
| 12 | 180 s | nenhuma | 60% | 75 Mbit/s | 52 s + 32 s |

Não medido: os processos Node de cada monitor (estimados em ~1,4 GB para 12), chat, muitos cortes ao mesmo tempo e horas seguidas. Por isso o teto do servidor (`MAX_CONCURRENT_MONITORS`, hoje 5 por padrão) sobe para **10**, não 12. Antes de vender o Business, medir de novo.
