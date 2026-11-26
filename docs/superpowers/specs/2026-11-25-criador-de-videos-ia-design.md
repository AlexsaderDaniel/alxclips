# Criador de Vídeos com IA: diagnóstico, tecnologias e plano

Origem: pedido do dono (25/11/2026). Regra de ouro: **orçamento R$ 0,00** (só ferramentas gratuitas, open source e locais; nada de API paga, cartão ou teste com cobrança automática) e **arquitetura pronta para trocar por APIs pagas depois, sem reconstruir**.

Estado: **adiado** (25/11/2026): o dono decidiu deixar esta ferramenta para quando a plataforma estiver dando retorno financeiro. Nada foi construído, só a aba "Geração de IA" com o selo "Em breve" (`/app/ia`) e a **Voz IA**, que já funciona. O prompt original está guardado em `docs/futuro/criador-de-videos-ia-prompt.md`; o plano abaixo fica pronto para retomar.

## 1. Diagnóstico do que já existe

| Área | Hoje | Serve ao criador de vídeos? |
|---|---|---|
| Site | `apps/web`: Next 16, React 19, Tailwind 4; menu em `components/app-shell.tsx`; telas como Voz IA, Projetos, Monitores | Nova aba "Criar vídeo" no mesmo padrão |
| Backend assíncrono | `apps/worker` (Node/tsx) com **BullMQ + Redis** (`packages/exports/src/queue.ts`) e tabela `jobs` (tipos já previstos: `tts`, `stt`, **`ai_video`**; tentativas, idempotência, resultado, erro) | Sim: fila e estado das tarefas, com retomada |
| Banco e arquivos | Postgres (5433), S3 local RustFS (9000), `packages/storage` (`S3Like`) | Sim: cenas e imagens ficam no S3, metadados no Postgres |
| Login | Twitch + iron-session (`lib/session.ts`, `requireUser`) | Sim: isolamento por usuário já é o padrão |
| Créditos e custos | `packages/credits` (livro de créditos, `debit/grant/refund`, `creditsFor` só para render) e `packages/costs` (`cost_events`, `priceOf`), com o Financeiro no admin | Sim: criar `creditsFor("ai_video", …)` e gravar custo real (R$ 0 no local) |
| Projeto e editor | `packages/project` (JSON é a fonte da verdade: assets, trilhas, clipes), `packages/openreel-adapter`, editor OpenReel em iframe, "Criar projeto", importação de mídia, render por FFmpeg (`packages/render`) | **Sim, e é o destino**: o criador monta o JSON do projeto e abre no editor existente. Nenhum editor novo |
| Voz | Página Voz IA: Piper (masculinas) e Kokoro (femininas), amostras, seam `Synth` em `lib/voice.ts` | Sim: narração de cada cena |
| Legendas | Whisper local (`tools/whisper`) e ferramenta de legendas do editor | Sim: sincronização e legendas |
| FFmpeg | 9.1 com `libx264`, `h264_nvenc`, `zoompan`, `xfade` | Sim: montagem, movimento de câmera e transições sem custo |

Máquina: RTX 5060 **8 GB** (cerca de 6 GB livres com o resto aberto), 32 GB de RAM, Ryzen 5 5600GT, SSD de 1 TB. Python só o 3.14 (PyTorch para a RTX 5060 precisa do CUDA 12.8: há wheel `torch 2.11+cu128` para Python 3.14, conferido). **Ollama não está instalado.**

## 2. Tecnologias gratuitas recomendadas (licenças a reconfirmar antes de usar)

- **Roteiro, cenas e prompts:** Ollama + um modelo de 7B quantizado (Qwen2.5-7B-Instruct, Apache-2.0, ~5 GB; alternativa Gemma 3). Saída em JSON validado.
- **Imagens:** FLUX.1 [schnell] (Apache-2.0, quantizado para caber em 8 GB, via `diffusers`) como primeira escolha; SDXL (OpenRAIL++) com IP-Adapter como alternativa. **Evitar SDXL-Turbo/SD-Turbo** (licença não comercial). Tempo por imagem a medir (estimativa: 20 a 60 s).
- **Consistência de personagem:** ficha textual fixa do personagem + imagem de referência (IP-Adapter) + semente fixa; LoRA por personagem fica para depois (treino apertado em 8 GB). Será "boa o bastante", não perfeita, e dizemos isso na tela.
- **Movimento:** `zoompan` e `xfade` do FFmpeg (zoom, panorâmica, transições). Efeito de profundidade (estimador de profundidade pequeno, Apache-2.0) fica para uma fase futura.
- **Voz e legendas:** o que já existe (Voz IA e Whisper). A duração de cada cena vem do áudio gerado para o trecho.
- **Aumentar resolução (1440p e 4K):** redimensionamento do FFmpeg agora; Real-ESRGAN (BSD-3) depois.

### O que NÃO existe de graça nesta máquina (e a tela deve dizer)
- **Animação 2D/3D de verdade e vídeo gerado por IA** (movimento criado pela IA): modelos de vídeo abertos em 8 GB são lentos e curtos demais. Esses estilos aparecem como **indisponíveis neste ambiente** (cartão cinza com a explicação) até haver provedor externo.
- **"3D"** passa a ser um **estilo de imagem** (aparência de render 3D), não modelagem 3D.
- Estilos reais agora: Ilustração, Realista, Documentário, Anime, 3D como estilo de imagem, Personalizado.

## 3. Arquitetura (provedores trocáveis)

Pacote novo `packages/video-ai` (interfaces e regras, sem tela) com **provedores independentes**:

- `LlmProvider` (local: Ollama; futuro: API externa), `ImageProvider` (local: FLUX/SDXL; futuro: API), `VoiceProvider` (reaproveita o `Synth` de `lib/voice.ts`), `VideoProvider` (só futuro).
- Um registro escolhe o provedor pela configuração (`AI_*_PROVIDER` no `.env`, com perfis de desenvolvimento e produção). **Nenhum serviço pago é ativado sozinho**; chaves só no backend.
- Tarefas demoradas viram jobs `ai_video` na fila do worker (BullMQ), com estado salvo no banco: dá para fechar a página, tentar de novo sem perder as cenas prontas e regenerar só uma cena.
- **Modo demonstração:** imagens de exemplo, sempre marcadas na tela como "demonstração", nunca passadas por IA de verdade.

Dados (novas tabelas, migrações próprias): `video_projects` (roteiro, estilo, formato, modo, estado), `video_scenes` (ordem, trecho, descrição visual, prompt, personagens, cenário, duração, arquivo, estado) e, nas fases seguintes, `characters` e `visual_profiles` (biblioteca e perfil visual do canal). O resultado final é o **JSON do projeto** existente, aberto no editor atual.

Créditos: estimativa antes de começar, confirmação do usuário, débito **só por cena concluída**, devolução se a tarefa falhar ou for cancelada. Custo real de serviço externo (`cost_events`) fica separado do consumo interno de créditos; no local é R$ 0.

## 4. Plano por fases (cada uma termina testada e commitada)

1. **Estrutura e interface:** aba "Criar vídeo" no menu e o fluxo em 8 etapas (Roteiro, Referências, Estilo, Configurações, Cenas, Geração, Edição, Exportação); entrada do roteiro (colar, `.txt`, usar um roteiro salvo); envio de referências; seletores de estilo (com os indisponíveis marcados); formato, resolução, FPS e qualidade respeitando o plano; tabelas e rotas; interfaces dos provedores com o provedor de demonstração.
2. **IA local de texto:** instalar o Ollama, analisar o roteiro, dividir em cenas, descrição visual e prompt por cena, **storyboard** editável (aprovar, editar, trocar a ordem, excluir, adicionar, outra ideia).
3. **Imagens locais:** instalar o gerador, gerar por cena, referências e consistência, regenerar uma cena só, fila e progresso.
4. **Áudio e montagem:** narração por trecho, duração das cenas pela narração, legendas, montagem do projeto.
5. **Editor:** abrir no editor existente, movimentos de câmera e transições, exportar.
6. **Otimização:** desempenho, memória da placa, consistência, preparar a troca por APIs.

Fora do início (arquitetura só deixa o lugar): biblioteca de personagens, perfil do canal, thumbnails, Shorts a partir de vídeo longo, tradução e dublagem, múltiplas versões.

## 5. Riscos e honestidade

- É um projeto grande (várias semanas de trabalho): por isso as fases e a ordem acima; a Fase 1 já entrega a experiência completa com demonstração.
- Qualidade e velocidade locais ficam abaixo das APIs pagas: um vídeo de 20 cenas pode levar de 10 a 20 minutos só nas imagens.
- Downloads grandes e só com autorização explícita, com nome, origem e tamanho: Ollama (instalador) e modelo de texto (~5 GB) na Fase 2; PyTorch e modelo de imagens (vários GB) na Fase 3.
- Licença de cada modelo conferida antes de entrar; modelos de licença não comercial ficam fora.
