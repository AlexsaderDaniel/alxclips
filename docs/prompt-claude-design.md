# Prompt para o Claude Design — protótipo do ALXclips

Cole tudo abaixo no Claude Design.

---

Crie um **protótipo interativo e clicável** de um SaaS web chamado **ALXclips**, em **português do Brasil**, **desktop-first** (quadro de 1440×900, funcionando até 1024 px de largura). É só visual: dados de exemplo fixos, sem back-end. Quero navegar por todas as telas abaixo e sentir o fluxo.

## O produto

O clipador de live gasta horas assistindo a lives inteiras para achar 30 segundos que rendem um vídeo curto. No ALXclips ele **cola o link de uma live da Twitch**, a IA **monitora em tempo real** e entrega **cortes prontos** numa aba de revisão, cada um com **pontuação** e **motivo** (pico de chat, risada). Ele aprova, descarta ou ajusta início e fim, abre o corte numa **linha do tempo totalmente editável** (legenda, enquadramento 9:16, texto, áudio) e **exporta em MP4**. Tudo funciona com um saldo único de **créditos**.

Público: clipadores (cortam lives de terceiros para Shorts, Reels e TikTok) e streamers (cortam a própria live). Gente jovem, rápida, acostumada a ferramentas de edição. Querem velocidade: revisar 20 cortes em poucos minutos, quase sem usar o mouse.

Princípio que guia o design: **a IA nunca entrega um vídeo final, entrega um projeto editável.** A interface deve deixar sempre claro o que foi feito pela IA e o que foi editado pelo usuário, e nada pode parecer "fixo" antes de exportar.

## Direção visual

- **Tema escuro como principal** (ferramenta de edição, uso longo). Tema claro é opcional.
- Identidade **original**: não copie Twitch, CapCut, Premiere nem o logo de nenhuma marca. Nada de roxo da Twitch como cor de marca. Proponha um único acento de cor forte e consistente, mais neutros bem trabalhados. Contraste mínimo AA.
- Densidade de ferramenta profissional (limpa, sem decoração gratuita), mas **calorosa o suficiente para não parecer painel corporativo**. Tipografia nítida, números tabulares onde houver métricas, hierarquia clara.
- Sem imagens de pessoas reais e sem canais reais. Miniaturas de vídeo são **quadros abstratos gerados** (gradientes, formas). Canais de exemplo fictícios, como `gaulesa_fake`, `mestre_do_pix`, `nina_plays_br`.
- Microinterações sutis: um corte novo entra na lista com animação curta; botões respondem; nada que atrase quem está revisando rápido.

## Telas (todas navegáveis, com menu lateral)

Menu do app: **Monitores · Cortes · Projetos · Perfil de corte · Créditos**. Menu admin separado (ver tela 9). No topo: saldo de créditos (ex.: 142) e o avatar.

**1. Entrar.** Uma frase de promessa ("Cole a live. A gente acha os melhores momentos.") e **um botão: "Entrar com Twitch"**. Sem formulário, sem cadastro.

**2. Monitores (tela inicial).** Campo grande e central: **"Cole o link da live"** com botão "Monitorar". Ao lado do campo, um seletor **"Como detectar os momentos"** com três opções, nomeadas pelo que detectam (nunca por tamanho de canal): **Pelo chat**, **Pelo volume da live**, **Pelo chat e pelo volume**. Embaixo do seletor, um texto curto que muda com a opção e diz quando ela funciona bem:
- Pelo chat: marca quando as pessoas reagem no chat de uma vez (muitas mensagens, risadas, emotes); se o chat quase não anda, nada é marcado.
- Pelo volume: marca quando o som da live sobe de repente (grito, risada, reação forte); não depende do chat; funciona melhor com a voz do streamer como som principal; música ou jogo muito alto o tempo todo atrapalham.
- Pelo chat e pelo volume: usa os dois sinais; gera mais cortes, alguns serão descartados na revisão.

Um bloco recolhível **"Como usar o monitor"** com: o monitor assiste por você e separa os melhores momentos em Cortes; nos primeiros 1 a 2 minutos ele só aprende o ritmo da live; aprovar e descartar os cortes ajuda a medir a qualidade; se algo aconteceu e não foi marcado, use "Cortar agora"; quando a live acaba o monitor fica em "Aguardando entrar no ar" e volta sozinho quando o canal abrir de novo (só **Parar** encerra de vez); o plano gera até 10 cortes automáticos por hora em cada live (o "Cortar agora" não conta); o vídeo fica guardado poucos minutos e cortes não aprovados em 48 horas são apagados.

Abaixo, cartões dos monitores: canal, **status** (`Iniciando`, `Aguardando entrar no ar`, `Monitorando há 1h 24min`, `Pausado`, `Parado`, `Erro de conexão`, com cores e ícones distintos), forma de detecção usada, cortes gerados. Ações por estado:
- **Monitorando:** **Cortar agora (últimos 45 s)** (com retorno "Corte pedido: aparece em Cortes em cerca de 20 segundos") e **Parar**.
- **Iniciando / Aguardando entrar no ar / Pausado:** **Parar**.
- **Parado ou com erro:** **Retomar** (cria o monitor de novo no mesmo canal, com a mesma detecção) e **Excluir** (pede confirmação: "Excluir canal da lista? Os cortes já aprovados continuam disponíveis"; só vale para monitor parado; se estiver ativo, mensagem "Pare o monitor antes de excluir").

Indicador de limite do plano: "3 de 5 lives em uso" (um canal em espera conta). Mostre estados: vazio (primeira vez), link inválido ("Esse link não é de um canal da Twitch"), limite atingido ("Você já está usando todos os monitores do seu plano"), canal não encontrado, live acabou e voltou a aguardar.

**3. Cortes (a tela mais importante).** Revisão em tempo real, pensada para teclado.
- Abas: **Pendentes (12) · Aprovados · Descartados**.
- Coluna esquerda: lista de cartões de corte. Cada cartão: miniatura vertical 9:16 com duração, **pontuação 0–100** com barra, **chip de motivo** (`Pico de chat`, `Risada`, `Pico de volume`, `Manual`), canal e "há 2 min". Cortes novos chegam no topo com um contador discreto "3 novos".
- Painel direito: **player grande** do corte selecionado e, abaixo dele, uma **faixa de ajuste** com duas alças (início e fim) que podem avançar para fora do corte, até 5 s para cada lado, mostrando a margem extra esmaecida. Ao lado, um **mini-gráfico das mensagens por segundo do chat** com a linha de base e o pico marcado, para explicar "por que a IA escolheu isso".
- Ações: **Aprovar**, **Descartar**, **Abrir no editor**. Atalhos visíveis na tela: `A` aprovar, `D` descartar, `J`/`K` próximo/anterior, `Espaço` reproduzir. Aprovar avança sozinho para o próximo.
- Cortes por volume e manuais não têm gráfico de chat: nesses, o painel mostra o motivo ("o som da live subiu" ou "você pediu este corte").
- Estados: lista vazia ("Nada por aqui ainda. Estamos de olho no chat."), carregando prévia, corte expirado ("Esse trecho já saiu do buffer").

**4. Perfil de corte.** Formulário claro, com **prévia do efeito** ("com essa configuração, cerca de 6 cortes por hora"):
- Tipos de momento: `Pico de chat` ligado; `Risada` e `Grito` com selo "em breve".
- **Sensibilidade**: controle deslizante entre "Menos cortes, mais certeiros" e "Mais cortes".
- Duração mínima e máxima do corte; margem antes e depois do pico; intervalo mínimo entre cortes.
- Formato: `9:16` ou `16:9`.

**5. Editor de linha do tempo.** O mais denso. Layout:
- Barra superior: nome do projeto, **"Salvo há 2 s"**, desfazer/refazer, **histórico de versões**, botão **Exportar**.
- Esquerda: painel de mídia do projeto (o corte de origem, texto, legendas).
- Centro: **prévia vertical 9:16** com um **retângulo de enquadramento arrastável** sobre o vídeo original 16:9 (é o reenquadramento), controles de reprodução.
- Direita: **inspetor** do clipe selecionado (posição e zoom, volume, fade, estilo da legenda: fonte, cor, contorno, posição).
- Embaixo: **linha do tempo multitrilha** com **Vídeo, Áudio, Texto, Legenda**, régua, playhead, zoom, dividir (`S`), aparar nas bordas. **Cada clipe mostra a origem**: um selo discreto "IA" nos clipes criados pela IA e "Você" nos editados. Um chip no canto mostra a origem do projeto ("Pico de chat · pontuação 82 · @gaulesa_fake").
- Mostre pelo menos: um corte com legenda gerada, um texto sobreposto e um clipe selecionado com o inspetor aberto.

**6. Exportar (janela modal).** Formato `9:16`/`16:9`, **estimativa antes de confirmar** ("Esta exportação consome ≈ 4 créditos. Seu saldo: 142"), botão Exportar. Depois: barra de progresso, estado "Pronto" com **Baixar MP4**. Mostre também "Créditos insuficientes" com ação clara, e falha com "devolvemos seus créditos".

**7. Projetos.** Grade de projetos com miniatura, nome, origem (canal e data), situação (`Rascunho`, `Exportado`), busca e ordenação.

**8. Créditos.** Saldo grande, **extrato** de lançamentos (+100 "Ajuste do administrador", −4 "Exportação", −1 "Monitoramento excedente"), uso do plano Beta ("62 de 100 h monitoradas", "armazenamento 3,2 de 20 GB"). Sem compra automática por enquanto: um aviso "Para adicionar créditos, fale com o administrador".

**9. Admin (menu separado, só administrador).** Sete telas, cada uma responde **uma pergunta**:
1. **Visão do mês**: receita, custo total, margem, comparação com o mês anterior.
2. **A pagar**: gasto acumulado do mês por provedor (voz, vídeo por IA, VPS, armazenamento), **previsão até o fim do mês**, barra de limite por provedor.
3. **Uso por cliente**: tabela com custo, receita e margem por cliente; **margem negativa em destaque**.
4. **Monitores ao vivo**: lives monitoradas agora, saúde de cada worker, último sinal, cortes por hora, falhas.
5. **Jobs e filas**: renders e processamentos pendentes, falhos, tentativas.
6. **Usuários e créditos**: ajustar créditos, suspender conta, ver histórico.
7. **Alertas e limites**: limite mensal por provedor e por cliente, com "alertar" ou "pausar automaticamente".
Valores de custo em **US$**, receita em **R$**; deixe claro quando é estimativa.

## Dados de exemplo

Use números verossímeis e consistentes entre as telas. Gírias do chat podem aparecer nos sinais ("kkkkk", "rsrs", emotes), mas **não mostre mensagens reais de pessoas**. Textos de interface em pt-BR, tom direto e amigável ("Cole a live", "Corte aprovado", "Esse trecho já saiu do buffer"). Termos fixos: **corte**, **live**, **pico**, **monitor**, **créditos**.

## Fora do escopo do protótipo

Pagamento, cadastro por e-mail, termos de uso, vídeo gerado por IA, voz, edição por comando e outras plataformas além da Twitch. Pode aparecer o selo "em breve" onde indicado.

## Como quero a entrega

1. Protótipo **navegável** com todas as telas e os estados citados (vazio, carregando, erro, limite, sucesso).
2. **Tema escuro** completo; foco visível em tudo que é interativo; atalhos de teclado documentados na própria tela de Cortes.
3. Ao final, liste os **tokens de design** que você usou (cores com nomes, escala tipográfica, espaçamentos, raios, sombras) e os **componentes reutilizáveis** (cartão de corte, chip de motivo, faixa de ajuste, trilha da linha do tempo, selo IA/Você). Vou reproduzir isso em Next.js com React e TypeScript, então prefira componentes simples e bem separados.
4. Se alguma decisão de design contrariar o que escrevi, **explique em uma linha** o motivo em vez de mudar em silêncio.
