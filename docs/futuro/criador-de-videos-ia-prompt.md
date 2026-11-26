# Criador de Vídeos com IA: prompt original do dono (guardado)

Guardado em 25/11/2026. **Adiado de propósito:** o dono decidiu deixar esta ferramenta para quando a plataforma estiver dando retorno financeiro. Por enquanto o site só mostra a aba "Geração de IA" com o selo "Em breve" (`/app/ia`).

O diagnóstico, as tecnologias gratuitas e o plano em fases que eu preparei a partir deste prompt estão em `docs/superpowers/specs/2026-11-25-criador-de-videos-ia-design.md`. A **Voz IA** (texto em voz, local) já está pronta e foi o primeiro passo desta ideia.

---

ALXclips — DESENVOLVIMENTO DO CRIADOR DE VÍDEOS COM INTELIGÊNCIA ARTIFICIAL
1. Visão geral do projeto
Quero desenvolver uma ferramenta completa dentro da plataforma ALXclips chamada Criador de Vídeos com IA.
O objetivo é permitir que qualquer usuário transforme um texto, roteiro ou narração em um vídeo completo, utilizando inteligência artificial para interpretar o conteúdo, planejar cenas, gerar imagens ou vídeos e organizar tudo de acordo com o contexto do roteiro.
A ferramenta deverá funcionar como um verdadeiro diretor de produção audiovisual com inteligência artificial.
O usuário não deverá precisar procurar imagens manualmente, pensar em cada cena ou organizar individualmente os materiais. A IA deverá realizar esse trabalho de forma inteligente, respeitando as instruções e referências fornecidas.
A ferramenta deverá ter aparência profissional, moderna e intuitiva, seguindo a identidade visual da ALXclips:

* Azul royal.
* Preto.
* Cinza.
* Branco.

REGRA FUNDAMENTAL: nosso orçamento atual é de R$ 0,00.
Estamos desenvolvendo e testando a plataforma. Não quero contratar APIs pagas ou utilizar serviços que possam gerar cobranças neste momento.
Toda a implementação deverá priorizar ferramentas gratuitas, modelos open source e processamento local.
Quando a plataforma estiver validada e funcionando, poderemos contratar APIs pagas para melhorar a qualidade e a velocidade das gerações.
2. ANÁLISE INICIAL DO PROJETO
Antes de começar a desenvolver:

1. Analise toda a estrutura atual da ALXclips.
2. Identifique as tecnologias utilizadas.
3. Verifique o frontend e o backend.
4. Identifique o banco de dados.
5. Analise o sistema atual de autenticação.
6. Verifique o sistema de créditos.
7. Identifique o editor de vídeos existente.
8. Analise os componentes que podem ser reutilizados.
9. Verifique quais bibliotecas e dependências já estão instaladas.

Não crie funcionalidades duplicadas.
Não altere funcionalidades existentes sem necessidade.
Primeiro apresente um diagnóstico da arquitetura e um plano de implementação.
Depois, desenvolva a ferramenta por etapas.
3. ENTRADA DO ROTEIRO
O usuário deverá encontrar um campo principal onde poderá:

* Colar um texto.
* Inserir um roteiro completo.
* Enviar um arquivo de texto.
* Informar uma narração que será utilizada no vídeo.
* Utilizar um roteiro previamente criado dentro da ALXclips.

A inteligência artificial deverá analisar o conteúdo enviado e compreender:

* O assunto principal.
* O contexto de cada parágrafo.
* Os acontecimentos narrados.
* Os personagens envolvidos.
* Os ambientes e cenários.
* As emoções transmitidas.
* A sequência cronológica dos acontecimentos.
* Os momentos que precisam de maior destaque visual.

A IA deverá dividir automaticamente o roteiro em cenas.
Cada cena deverá possuir uma descrição visual detalhada, indicando exatamente o que deverá aparecer na imagem ou no vídeo.
Não quero imagens genéricas que não tenham relação com o conteúdo narrado.
Cada cena deverá representar visualmente o trecho correspondente do roteiro.
4. PERSONALIZAÇÃO DE PERSONAGENS E REFERÊNCIAS VISUAIS
Essa será uma das funcionalidades mais importantes da ferramenta.
O usuário poderá enviar imagens de referência para orientar a criação visual do vídeo.
Exemplos:

* Mascote utilizado em um canal dark do YouTube.
* Personagem próprio.
* Pessoa fictícia.
* Logotipo.
* Imagem de referência de determinado estilo.
* Cenários e ambientes.
* Roupas e acessórios.

A IA deverá analisar as imagens enviadas e utilizá-las como referência durante a criação das cenas.
Consistência visual
Se o usuário enviar a imagem de um mascote, a IA deverá tentar preservar suas características visuais em todas as cenas em que ele aparecer.
Não deverá criar um personagem completamente diferente a cada geração.
O mesmo princípio deverá ser aplicado a:

* Características físicas.
* Roupas.
* Cores.
* Acessórios.
* Proporções.
* Identidade visual.
* Características dos cenários.

O usuário poderá cadastrar mais de uma referência visual e informar onde cada uma deverá ser utilizada.
Biblioteca de personagens
Criar uma funcionalidade para salvar personagens e mascotes.
O usuário poderá cadastrar um personagem uma única vez e reutilizá-lo em diferentes projetos.
Guardar suas características visuais e imagens de referência para facilitar a continuidade entre vídeos.
Também quero permitir que o usuário salve um perfil visual do seu canal.
Esse perfil poderá conter:

* Mascote.
* Personagens.
* Paleta de cores.
* Estilo de ilustração.
* Estilo de cenários.
* Identidade visual.
* Referências de composição.

Assim, quando começar um novo vídeo, a IA poderá recuperar essas informações e manter a identidade visual do canal.
5. ESCOLHA DO ESTILO VISUAL
Antes de iniciar a geração, o usuário deverá escolher como deseja que o vídeo seja produzido.
Disponibilizar as seguintes opções:
Ilustração

* Imagens estáticas ilustradas.
* Desenho digital.
* Arte conceitual.
* Ilustrações cinematográficas.

3D

* Personagens tridimensionais.
* Cenários 3D.
* Renderização realista.
* Estilo animação 3D.

Animação

* Animações 2D.
* Animações 3D.
* Estilo cartoon.
* Animação cinematográfica.

Realista

* Imagens fotorrealistas.
* Cenas cinematográficas.
* Ambientes realistas.
* Aparência de gravação profissional.

Documentário

* Estilo documental.
* Imagens de apoio.
* Cenas históricas.
* Fotografia cinematográfica.

Anime

* Estilo anime.
* Ilustrações japonesas.
* Cenas inspiradas em animações orientais.

Personalizado
O usuário poderá descrever o estilo desejado através de um campo de texto.
IMPORTANTE: a escolha do estilo deverá determinar o tipo de material visual gerado.
Por exemplo, se o usuário selecionar ilustração, a ferramenta deverá priorizar imagens estáticas ilustradas, e não tentar produzir animações complexas.
Se selecionar 3D, deverá utilizar modelos e ferramentas compatíveis com geração ou produção tridimensional.
A ferramenta deverá deixar claro quais estilos estão realmente disponíveis no ambiente atual.
6. CONFIGURAÇÕES DE VÍDEO
Criar uma área de configurações onde o usuário poderá escolher:
Formato

* 16:9 — YouTube.
* 9:16 — TikTok, Reels e Shorts.
* 1:1 — Quadrado.
* 4:5 — Instagram.
* Personalizado.

Resolução

* 720p.
* 1080p.
* 1440p (2K).
* 2160p (4K).

FPS

* 24 FPS.
* 30 FPS.
* 60 FPS.

Qualidade visual

* Econômica.
* Padrão.
* Alta.
* Ultra.

Essas configurações deverão respeitar os limites do plano contratado pelo usuário.
Não confundir resolução de exportação com qualidade de geração da imagem original. Caso seja necessário, utilizar redimensionamento ou upscaling.
7. INTELIGÊNCIA ARTIFICIAL PARA CRIAÇÃO DAS CENAS
Depois que o usuário enviar o roteiro e configurar o projeto, a IA deverá iniciar o processo de produção.
O funcionamento esperado:

1. Analisar o roteiro completo.
2. Identificar os contextos e acontecimentos.
3. Dividir o roteiro em cenas.
4. Criar uma descrição visual para cada cena.
5. Identificar personagens e referências necessárias.
6. Preparar os prompts de geração.
7. Gerar imagens ou vídeos de acordo com o estilo escolhido.
8. Organizar os arquivos na ordem correta.
9. Sincronizar as cenas com a narração, quando disponível.
10. Preparar o projeto final para edição e exportação.

Cada cena deverá possuir:

* Identificador.
* Trecho do roteiro correspondente.
* Descrição visual.
* Prompt de geração.
* Personagens envolvidos.
* Cenário.
* Estilo visual.
* Duração estimada.
* Arquivo gerado.
* Status de processamento.

A IA deverá manter continuidade visual entre cenas relacionadas.
8. STORYBOARD INTELIGENTE
Antes de gerar todas as imagens ou vídeos, quero que a ferramenta apresente um storyboard.
O storyboard deverá mostrar todas as cenas planejadas.
Cada cena deverá possuir uma prévia da descrição visual e do trecho do roteiro correspondente.
O usuário poderá:

* Aprovar uma cena.
* Editar sua descrição.
* Alterar o prompt.
* Solicitar outra ideia.
* Excluir uma cena.
* Adicionar uma nova cena.
* Alterar a ordem.
* Modificar o estilo visual de uma cena.

A geração final deverá acontecer somente depois da aprovação do usuário, caso ele esteja utilizando o modo assistido.
9. MODOS DE GERAÇÃO
Disponibilizar dois modos.
Modo 1 — Geração automática
O usuário envia o roteiro, escolhe as configurações e deixa a IA realizar o trabalho.
A IA interpreta, cria as cenas, gera os materiais visuais e organiza o vídeo automaticamente.
Modo 2 — Geração assistida
O usuário acompanha o planejamento e pode modificar as cenas antes da produção.
Permitir também regenerar apenas uma cena específica.
Não obrigar o usuário a produzir o vídeo inteiro novamente quando somente uma imagem estiver incorreta.
10. EDITOR DE CENAS
Após a geração, o projeto deverá ser aberto no editor integrado à ALXclips.
Não quero criar um editor completamente separado.
Reaproveite a estrutura do editor principal sempre que possível.
O editor deverá permitir:

* Visualizar todas as cenas.
* Reproduzir o vídeo.
* Alterar a duração de cada cena.
* Substituir imagens ou vídeos.
* Adicionar transições.
* Adicionar movimentos de câmera.
* Aplicar zoom.
* Adicionar efeitos.
* Inserir textos.
* Adicionar legendas.
* Ajustar a narração.
* Adicionar músicas e efeitos sonoros.
* Reorganizar as cenas.
* Alterar a ordem dos materiais.

Mesmo quando o usuário escolher imagens estáticas, oferecer recursos de movimento para deixar o vídeo mais dinâmico.
Exemplos:

* Zoom de aproximação.
* Zoom de afastamento.
* Panorâmica horizontal.
* Movimento vertical.
* Efeito de profundidade.
* Movimento de câmera cinematográfico.

Esses efeitos deverão funcionar sem exigir uma API paga.
11. ÁUDIO E NARRAÇÃO
A ferramenta deverá permitir:

* Enviar uma narração pronta.
* Utilizar uma narração criada pela IA da ALXclips.
* Escolher diferentes vozes, quando disponíveis.
* Configurar velocidade da fala.
* Ajustar entonação, quando suportado.
* Sincronizar cenas com a narração.
* Adicionar músicas de fundo.
* Adicionar efeitos sonoros.
* Ajustar volumes individualmente.

A duração das cenas deverá considerar o tempo de narração de cada trecho.
Para a geração de voz, procurar inicialmente alternativas gratuitas e locais.
Não depender da ElevenLabs ou de qualquer outra API paga nesta fase.
12. PROCESSAMENTO E ACOMPANHAMENTO
Criar uma interface que mostre o andamento da produção.
Exibir as seguintes etapas:

* Analisando roteiro.
* Planejando cenas.
* Preparando referências visuais.
* Gerando imagens e vídeos.
* Processando narração.
* Sincronizando cenas.
* Montando projeto.
* Finalizando produção.

Mostrar também:

* Porcentagem de conclusão.
* Quantidade de cenas concluídas.
* Quantidade de cenas restantes.
* Possíveis erros.
* Tempo estimado, somente quando houver dados suficientes.

O usuário deverá poder acompanhar o processamento sem precisar permanecer na página.
Caso ocorra um erro, permitir tentar novamente sem perder as cenas já concluídas.
Utilizar processamento assíncrono para tarefas demoradas.
13. ORÇAMENTO ZERO — TECNOLOGIAS GRATUITAS
Essa é uma regra obrigatória durante toda a fase atual de desenvolvimento.
Nosso orçamento é de R$ 0,00.
Não contratar APIs pagas, serviços premium ou qualquer ferramenta que gere cobranças.
Não utilizar cartões de crédito para ativar serviços.
Não utilizar períodos de teste que possam gerar cobranças automáticas.
Priorizar ferramentas open source, modelos gratuitos e processamento local.
Ferramentas que deverão ser avaliadas
Ollama
Utilizar para:

* Análise de roteiros.
* Interpretação de contextos.
* Divisão de cenas.
* Criação de descrições visuais.
* Preparação de prompts.
* Organização dos dados do projeto.

Stable Diffusion e alternativas
Avaliar modelos de geração de imagens que possam funcionar localmente.
Priorizar modelos compatíveis com a VRAM disponível.
FFmpeg
Utilizar para:

* Montagem de vídeos.
* Conversão de formatos.
* Sincronização de áudio.
* Aplicação de efeitos.
* Redimensionamento.
* Exportação.
* Processamento de arquivos.

Whisper ou alternativas
Avaliar ferramentas locais para:

* Transcrição de áudio.
* Identificação de trechos.
* Sincronização da narração.
* Criação de legendas.

Outras ferramentas open source
Você poderá pesquisar e recomendar outras ferramentas gratuitas que sejam úteis para o projeto.
Antes de utilizar qualquer dependência, verifique sua licença, compatibilidade e requisitos.
14. HARDWARE DISPONÍVEL PARA TESTES
O computador utilizado para desenvolver e testar a ALXclips possui:

* GPU: NVIDIA GeForce RTX 5060 8 GB GDDR7.
* RAM: 32 GB DDR4.
* CPU: AMD Ryzen 5 5600GT.
* SSD NVMe de 1 TB.

Considere essas especificações ao escolher modelos locais.
Não recomende modelos que exijam recursos incompatíveis com essa máquina.
Priorize modelos menores, quantizados e que possam funcionar com 8 GB de VRAM.
Caso determinada geração seja muito pesada, procure alternativas ou estratégias de processamento.
O objetivo é conseguir testar o máximo possível localmente.
15. ARQUITETURA PREPARADA PARA APIs PAGAS FUTURAS
Mesmo utilizando ferramentas gratuitas agora, quero que toda a arquitetura seja preparada para receber APIs pagas futuramente.
Não quero precisar reconstruir a ferramenta quando decidirmos investir.
Crie uma estrutura modular com provedores independentes.
Exemplos:

* Provedor local de geração de imagens.
* Provedor externo de geração de imagens.
* Provedor local de inteligência artificial.
* Provedor externo de inteligência artificial.
* Provedor local de geração de áudio.
* Provedor externo de geração de áudio.
* Provedor de geração de vídeos.

A interface deverá conversar com uma camada de serviços que escolhe o provedor configurado.
Dessa forma, poderemos substituir um modelo local por uma API externa sem modificar toda a aplicação.
As chaves de API deverão permanecer protegidas no backend.
Criar configurações separadas para desenvolvimento e produção.
Desenvolvimento:

* Processamento local.
* Modelos gratuitos.
* Ferramentas open source.
* Arquivos de demonstração.
* Nenhuma cobrança externa.

Produção futura:

* APIs pagas.
* Modelos de maior qualidade.
* Processamento em nuvem.
* Geração avançada de vídeos.
* Escalabilidade para múltiplos usuários.

Nenhum serviço pago poderá ser ativado automaticamente.
16. MODO DE DEMONSTRAÇÃO
Caso alguma funcionalidade ainda não possa ser executada gratuitamente, desenvolver um modo de demonstração.
Exemplos:

* Imagens de teste representando cenas geradas.
* Vídeos de demonstração.
* Simulação visual do processamento.
* Teste do storyboard.
* Edição e reorganização das cenas.
* Montagem de um vídeo com materiais de demonstração.

IMPORTANTE: nunca apresentar uma geração simulada como se fosse uma geração real de inteligência artificial.
Identificar claramente os materiais de demonstração.
O modo de demonstração deverá permitir testar a experiência completa da ferramenta enquanto as integrações reais são desenvolvidas.
17. SISTEMA DE CRÉDITOS DA ALXclips
A ferramenta deverá utilizar o sistema de créditos já existente na plataforma.
A geração deverá calcular o custo estimado antes de começar.
O consumo poderá considerar:

* Quantidade de cenas.
* Geração de imagens.
* Geração de vídeos.
* Resolução.
* Qualidade.
* Duração.
* Modelo utilizado.

Durante a fase gratuita, respeitar a lógica de créditos da ALXclips, mas não inventar cobranças externas.
O sistema deverá diferenciar consumo interno de créditos e custos reais de serviços externos.
Exibir o custo estimado e solicitar confirmação antes de iniciar.
Não descontar créditos por operações que não foram efetivamente realizadas.
Respeitar os planos, permissões e limites existentes.
18. INTERFACE E EXPERIÊNCIA DO USUÁRIO
Quero uma interface extremamente profissional.
Não quero uma tela simples com apenas um campo de texto e um botão.
A experiência deverá ser dividida em etapas organizadas:

1. Roteiro.
2. Referências visuais.
3. Estilo do vídeo.
4. Configurações.
5. Planejamento das cenas.
6. Geração.
7. Edição.
8. Exportação.

Utilizar:

* Cards.
* Seletores visuais.
* Pré-visualizações.
* Ícones.
* Indicadores de progresso.
* Animações discretas.
* Estados de carregamento.
* Mensagens de erro claras.

A interface deverá ser responsiva e seguir o padrão visual das demais ferramentas da ALXclips.
19. FUNCIONALIDADES FUTURAS
Deixar a arquitetura preparada para receber:

* Biblioteca de personagens e mascotes.
* Memória visual por canal do YouTube.
* Criação automática de thumbnails.
* Geração de vídeos a partir de links de referência.
* Criação automática de Shorts a partir de vídeos longos.
* Movimentos de câmera inteligentes.
* Efeitos sonoros gerados por IA.
* Continuidade de cenários entre cenas.
* Criação de múltiplas versões do mesmo vídeo.
* Tradução automática.
* Dublagem para outros idiomas.
* Perfis visuais reutilizáveis.
* Geração avançada de animações.

20. SEGURANÇA, ORGANIZAÇÃO E ESTABILIDADE
Implementar:

* Validação dos arquivos enviados.
* Limites de tamanho e formato.
* Proteção de endpoints.
* Verificação de permissões.
* Isolamento dos projetos por usuário.
* Tratamento de erros.
* Recuperação de tarefas interrompidas.
* Salvamento automático do progresso.
* Organização dos arquivos gerados.
* Controle de acesso ao processamento.

Não armazenar chaves de API no frontend.
Não permitir que um usuário acesse arquivos ou projetos de outro usuário.
21. PLANO DE IMPLEMENTAÇÃO
Quero que o desenvolvimento aconteça em etapas.
FASE 1 — Estrutura e interface

* Criar a página do Criador de Vídeos com IA.
* Implementar entrada de roteiros.
* Implementar upload de referências.
* Implementar seleção de estilos.
* Implementar configurações de vídeo.

FASE 2 — Inteligência artificial local

* Configurar Ollama.
* Implementar análise de roteiros.
* Dividir roteiros em cenas.
* Criar prompts visuais.
* Implementar o storyboard.

FASE 3 — Geração visual

* Configurar um modelo local de imagens.
* Implementar geração de imagens.
* Implementar referências visuais.
* Trabalhar a consistência de personagens.
* Implementar regeneração individual de cenas.

FASE 4 — Áudio e montagem

* Implementar processamento de áudio.
* Integrar ferramentas locais de narração quando viáveis.
* Integrar FFmpeg.
* Sincronizar cenas e áudio.
* Montar vídeos.

FASE 5 — Integração com editor

* Abrir projetos no editor principal.
* Permitir alterações.
* Adicionar movimentos e transições.
* Implementar exportação.

FASE 6 — Otimização

* Testar desempenho.
* Corrigir erros.
* Otimizar consumo de memória.
* Validar a consistência visual.
* Preparar a arquitetura para APIs externas.

22. RESULTADO FINAL ESPERADO
Quero que o Criador de Vídeos com IA seja uma das ferramentas mais completas da ALXclips.
A proposta é que o usuário consiga transformar um simples roteiro em um projeto audiovisual organizado, com imagens, animações ou vídeos gerados por inteligência artificial.
O resultado não deve ser apenas uma sequência aleatória de imagens.
A IA precisa compreender a história, respeitar o contexto, manter a identidade visual e construir uma sequência coerente.
O grande diferencial deverá ser permitir que o usuário forneça um roteiro e referências visuais, escolha como deseja o vídeo e deixe a inteligência artificial cuidar de todo o planejamento audiovisual.
REGRAS FINAIS PARA O CLAUDE CODE:

1. Não gastar dinheiro com APIs.
2. Não ativar serviços pagos.
3. Não utilizar ferramentas com cobrança automática.
4. Priorizar tecnologias gratuitas e locais.
5. Não simular funcionalidades reais sem deixar isso explícito.
6. Não comprometer funcionalidades existentes da ALXclips.
7. Não criar editores duplicados.
8. Manter o código modular e organizado.
9. Preparar tudo para futuras integrações pagas.
10. Testar cada etapa antes de avançar.

Primeiro apresente o diagnóstico da arquitetura atual, as tecnologias gratuitas recomendadas e o plano de implementação.
Depois, comece pela primeira fase e avance progressivamente, testando o funcionamento de cada recurso.
NOSSO OBJETIVO: CONSTRUIR O MÁXIMO POSSÍVEL DA ALXCLIPS COM R$ 0,00, VALIDAR O PRODUTO LOCALMENTE E SOMENTE DEPOIS INVESTIR EM APIS PAGAS.
