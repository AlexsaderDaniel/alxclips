# Riscos e roadmap

## Riscos legais e técnicos

O maior risco do produto é gravar e recortar lives de terceiros que os clipadores vão republicar. Não sou advogado e não verifiquei os termos da Twitch, do YouTube nem da Kick sobre captura por terceiros; isso precisa de parecer jurídico antes do lançamento público.

| Risco | Por quê | Mitigação | Gravidade |
| --- | --- | --- | --- |
| Direitos autorais e termos das plataformas | o modo B copia vídeo de terceiros; os cortes serão republicados | parecer jurídico; buffer curto e descartado; aceite dos termos pelo usuário, que responde pelo que publica; fluxo de remoção; modo A como contingência | Alta |
| Plataforma bloquear ou limitar o acesso | a API, o chat e o vídeo seguem regras que mudam | uma camada por plataforma; começar pela Twitch com API oficial; acompanhar mudanças de política | Alta |
| Custo de IA estourar a margem | vídeo por IA custa de US$ 60 a 141 por 10 minutos | créditos, estimativa antes de gerar, limites e alertas no painel | Alta |
| Clonagem de voz sem consentimento | vozes de streamers podem ser clonadas para enganar | não incluir clonagem no MVP; exigir declaração de consentimento quando entrar | Média |
| Detecção fraca | só o chat perde momentos em que a live fica em silêncio | feedback de aprovar e descartar; áudio na fase 2; perfil de sensibilidade | Média |
| Escala dos workers | cada live é um processo longo | limite por plano, medição de custo por hora, workers isolados, teste de carga | Média |
| Dependência de provedor | preço ou API de voz e vídeo mudam | interface única por serviço, com ElevenLabs e Gemini intercambiáveis | Média |
| Concorrência | o CapCut já tem voz e auto-cut; Eklipse e similares já cortam lives de streamers | foco no que eles não têm: monitorar por link, estilo de vídeo e edição total; validar no beta | Média |
| Escopo grande | seis frentes de produto | fases com critério de passagem (próxima seção) | Média |

## Roadmap em fases

Cada fase só começa quando a anterior cumpre seu critério de passagem; assim o vídeo por IA, o item mais caro, só entra com demanda e margem comprovadas. As metas numéricas são definidas pela equipe antes de cada fase.

1. **Fase 0, validar a detecção.** Rodar a pontuação por chat em lives reais de alguns streamers e medir quantos cortes sugeridos um clipador aprovaria. Passa quando a taxa de aprovação atinge a meta definida (sugestão: partir de 50%).
2. **Fase 1, MVP.** Monitoramento por link, aba Cortes, editor de linha do tempo, exportação MP4, créditos e painel de custos. Passa quando o beta fechado com clipadores aprova os cortes, o custo por hora monitorada está medido e o parecer jurídico sobre captura está em mãos.
3. **Fase 2, voz e comando.** Texto para voz com ElevenLabs e Gemini, edição por comando, áudio e legendas automáticas. Passa quando a margem por cliente é positiva com custos reais.
4. **Fase 3, vídeo por roteiro.** Geração no estilo pedido, com cobrança por segundo. Passa quando o custo por vídeo cabe no preço e há demanda comprovada.
5. **Fase 4, editores e empresas.** Equipes, permissões, API e outras plataformas de live.
