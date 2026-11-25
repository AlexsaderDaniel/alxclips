/** Tradução do editor, parte A: carregamento, mixer de áudio, reparo e editor espectral, diálogos gerais (arquivo, colaboração, compressão, proxies, exportação). */
export const MORE_A: Record<string, string> = {
  // abertura
  "Loading editor...": "Carregando o editor...", "Could not create project": "Não foi possível criar o projeto", "Loading shared video...": "Carregando o vídeo compartilhado...",

  // mixer de áudio
  "Audio Mixing Console": "Mesa de mixagem de áudio", "Audio Mixer": "Mixer de áudio", "Add bus": "Adicionar barramento", Output: "Saída",
  "Dialogue / Music / FX": "Diálogo / Música / Efeitos",
  "No audio tracks in timeline. Add audio or video tracks to see channel strips.": "Não há trilhas de áudio na linha do tempo. Adicione trilhas de áudio ou vídeo para ver os canais.",
  "Master volume fader": "Controle do volume geral", "Hz | Channels:": "Hz | Canais:",
  "Create Dialogue, Music and FX buses and route tracks by role": "Criar barramentos de Diálogo, Música e Efeitos e direcionar as trilhas por função",
  "Sample Rate:": "Taxa de amostragem:", "Close mixer": "Fechar o mixer", Master: "Geral",
  "Add effect": "Adicionar efeito", "Loading plugins…": "Carregando plugins…", Latency: "Latência", 
  "Short-term": "Curto prazo", Momentary: "Momentâneo", Analyzed: "Analisado", Integrated: "Integrado", "Loudness range": "Faixa de volume", "True peak": "Pico real",
  "Analyze renders the whole timeline mix offline (as an export would) and measures integrated loudness, loudness range and true peak.": "A análise processa a mixagem inteira da linha do tempo sem reproduzir (como uma exportação faria) e mede o volume integrado, a faixa de volume e o pico real.",
  "Loudness (LUFS, BS.1770-4)": "Volume (LUFS, BS.1770-4)", "Loudness analysis progress": "Andamento da análise de volume", "Loudness analysis failed": "A análise de volume falhou",
  Reset: "Redefinir", "Reset live loudness meter": "Redefinir o medidor de volume ao vivo", "Loudness target preset": "Predefinição de volume alvo", "Compare to": "Comparar com", "Loudness meter": "Medidor de volume",
  On: "Ligado", "Open plugin window": "Abrir a janela do plugin", "Audio plugins (Audio Unit) are available in the OpenReel desktop app.": "Os plugins de áudio (Audio Unit) estão disponíveis no aplicativo de computador.",
  "512 frames (safest)": "512 quadros (mais seguro)", Rescan: "Procurar de novo", "Bypassed:": "Ignorado:", "Rendering plugins… playback is dry until it is ready.": "Processando os plugins… a reprodução sai sem efeito até ficar pronto.",
  "Retry live": "Tentar ao vivo de novo", "Live block size": "Tamanho do bloco ao vivo", "Live preview": "Prévia ao vivo", "A plugin failed while rendering:": "Um plugin falhou durante o processamento:",
  Unblock: "Desbloquear", "256 frames": "256 quadros", "Its settings stay in the project.": "As configurações dele ficam no projeto.", "Remove plugin": "Remover o plugin", "128 frames (lowest latency)": "128 quadros (menor latência)",
  Sends: "Envios", "No automation. The level stays at its fader value.": "Sem automação. O nível fica no valor do controle.", "Add send": "Adicionar envio", "Add point at playhead": "Adicionar ponto na posição atual",
  Rs: "Trás dir.", Divergence: "Divergência", Ls: "Trás esq.", "LFE send": "Envio de graves (LFE)",
  "EQ frequency response curve": "Curva de resposta de frequência do equalizador", Presets: "Predefinições", Reduction: "Redução",

  // editor espectral
  Remove: "Remover", Brush: "Pincel", "Magic wand tolerance in dB": "Tolerância da varinha mágica em dB", Box: "Retângulo", "Highest frequency of the selected harmonics in Hz": "Maior frequência dos harmônicos selecionados em Hz",
  "Decoding audio…": "Decodificando o áudio…", "Colour map": "Mapa de cores", "Up to": "Até", "Frequency band": "Faixa de frequência",
  "A steady tone in this band continues on both sides of the selection. Heal carries it through, so it would stay. Remove takes it out, or select its whole length.": "Um tom constante nesta faixa continua dos dois lados da seleção. A restauração o mantém, então ele ficaria. Remover o tira, ou selecione o comprimento todo dele.",
  "Click a point to select the connected region of similar energy": "Clique em um ponto para selecionar a região conectada de energia parecida", "Edits on this clip": "Edições neste clipe", "Zoom out": "Reduzir o zoom",
  "Replace the selection by a smooth interpolation of its surroundings. Cheapest, and the lowest error when what lay underneath is silence or cannot be predicted, but it leaves a notch 5 to 10 dB quieter than the background": "Substitui a seleção por uma interpolação suave do que está em volta. É o mais simples e o de menor erro quando o que havia embaixo é silêncio ou não dá para prever, mas deixa um vão de 5 a 10 dB mais baixo que o fundo",
  "Channel to edit": "Canal a editar", Tolerance: "Tolerância", "Brush size in pixels": "Tamanho do pincel em pixels", "Clear selection": "Limpar a seleção", "Magic wand": "Varinha mágica",
  "Click a fundamental (or drag a box around it): the pitch is tracked through time and its overtones are selected as one region": "Clique em uma fundamental (ou arraste um retângulo em volta): a altura do som é seguida no tempo e seus harmônicos são selecionados como uma região só",
  "Local contrast": "Contraste local", Lasso: "Laço", "Brush size": "Tamanho do pincel",
  "Compare cells with their own surroundings instead of with the clicked cell's level: follows a whistle or hum whose level wanders and ignores the floor": "Compara as células com o que está em volta delas em vez do nível da célula clicada: acompanha um assobio ou zumbido de nível instável e ignora o ruído de fundo",
  "Soft edge in STFT cells": "Borda suave em células STFT", "The magic wand failed on this audio.": "A varinha mágica falhou neste áudio.", "Attenuation in dB": "Atenuação em dB", "Attenuate by": "Atenuar em",
  "Pan the spectrogram": "Mover o espectrograma", "Harmonics (the fundamental counts as one)": "Harmônicos (a fundamental conta como um)", "Could not apply that edit.": "Não foi possível aplicar essa edição.",
  "Number of harmonics, the fundamental counting as one": "Número de harmônicos, contando a fundamental como um", Harmonic: "Harmônico", "The harmonic tracker failed on this audio.": "O rastreador de harmônicos falhou neste áudio.",
  "That track is too short to select.": "Essa trilha é curta demais para selecionar.", "Frequency range": "Faixa de frequência", Harmonics: "Harmônicos", Heal: "Restaurar", Attenuate: "Atenuar",
  "Use Remove": "Usar Remover", "Analysing…": "Analisando…", "Bandwidth of each harmonic in cents": "Largura de cada harmônico em centésimos de semitom", "Bandwidth of each harmonic, cents": "Largura de cada harmônico, em centésimos de semitom",
  "Show the original, unedited spectrogram": "Mostrar o espectrograma original, sem edições", Bandwidth: "Largura de banda",
  "Live: every change appears on the timeline immediately. Undo in the editor window also undoes it here.": "Ao vivo: cada mudança aparece na linha do tempo na hora. Desfazer na janela do editor também desfaz aqui.",
  Revision: "Revisão", "Connecting to the editor…": "Conectando ao editor…",

  // sobre / IA / biblioteca
  "Running as": "Executando como", "An open source video editor for the browser and desktop.": "Um editor de vídeo de código aberto para o navegador e o computador.", Version: "Versão", Licence: "Licença",
  "Auto Captions": "Legendas automáticas", Tools: "Ferramentas", "Browse royalty-free audio for your projects": "Procure áudios livres de direitos para seus projetos", "AI-Powered Tools": "Ferramentas com IA",
  "Generate natural voiceovers from text": "Gere narrações naturais a partir de texto", "Filter Presets": "Predefinições de filtros", "Templates & Presets": "Modelos e predefinições",
  "Automate your editing with intelligent features": "Automatize sua edição com recursos inteligentes", "Save to media or download next time to keep it.": "Salve na mídia ou baixe da próxima vez para guardar.",
  "Apply cinematic color grades instantly": "Aplique correções de cor de cinema na hora", "Back to AI Tools": "Voltar às ferramentas de IA", "Start with pre-built project structures": "Comece com estruturas de projeto prontas",
  "Content Generation": "Geração de conteúdo", "Music & Sound Effects": "Músicas e efeitos sonoros", "Project Templates": "Modelos de projeto", "Sync and switch between multiple angles": "Sincronize e alterne entre vários ângulos",
  "Media Library": "Biblioteca de mídia", "Unsaved audio discarded": "Áudio não salvo descartado",

  // painel de mídia
  "MAKE IT MOVE": "COLOQUE EM MOVIMENTO", "Drop files to import": "Solte arquivos para importar", "Webcam, screen, or both": "Webcam, tela ou as duas", "Loading panel": "Carregando o painel", "OTHER WAYS TO START": "OUTRAS FORMAS DE COMEÇAR",
  "Could not copy credits": "Não foi possível copiar os créditos", "Could not replace media": "Não foi possível substituir a mídia", "Could not read this folder": "Não foi possível ler esta pasta",
  "Open in Source monitor": "Abrir no monitor de origem", "Free clips, music and SFX": "Clipes, músicas e efeitos grátis", 
  Subclip: "Subclipe", "Subtitle text": "Texto da legenda", "Import failed:": "Falha ao importar:", "Asset replacement failed:": "Falha ao substituir o arquivo:", "Asset not found": "Arquivo não encontrado",
  "Name Here": "Nome aqui", "Generating…": "Gerando…", "Create with KieAI": "Criar com KieAI", "Start from a recipe": "Começar por uma receita", "NEW RELEASE": "NOVIDADE",
  "No assets relinked": "Nenhum arquivo foi revinculado", "Credits copied": "Créditos copiados", "Could not add media": "Não foi possível adicionar a mídia", "Files stay on your device": "Os arquivos ficam no seu dispositivo",
  "Add to timeline": "Adicionar à linha do tempo", "Choose it again or relink the missing assets individually.": "Escolha de novo ou revincule os arquivos ausentes um a um.",
  "CinemaDNG sequence not imported": "Sequência CinemaDNG não importada", "Replace asset": "Substituir arquivo",
  "Check that the files match the missing assets and can be decoded. You can also relink each asset individually.": "Confira se os arquivos correspondem aos ausentes e se podem ser decodificados. Você também pode revincular cada arquivo individualmente.",
  "Caption text here": "Texto da legenda aqui", "Retry generation": "Tentar gerar de novo", "Folder picker not supported": "Seleção de pasta não suportada", "Cannot load the image data for this asset.": "Não foi possível carregar a imagem deste arquivo.",
  "Generation in progress…": "Geração em andamento…", "Failed to open KieAI": "Falha ao abrir o KieAI", "Podcast clip, montage, explainer": "Corte de podcast, montagem, explicativo", "Import Media": "Importar mídia",
  "Please relink assets individually using the refresh button on each missing asset.": "Revincule os arquivos um a um usando o botão de atualizar em cada arquivo ausente.", "Copy credits": "Copiar créditos",
  "Generating thumbnail": "Gerando a miniatura", "Failed to generate background:": "Falha ao gerar o fundo:", "Browse stock footage": "Procurar vídeos de banco de imagens", Failed: "Falhou", "Record screen or camera": "Gravar tela ou câmera",

  // canais de áudio
  "Right only": "Só o direito", "Swap L/R": "Trocar E/D", Apply: "Aplicar", Preset: "Predefinição", "Source channel for each clip channel": "Canal de origem para cada canal do clipe", "Split to mono clips": "Dividir em clipes mono",
  "Left only": "Só o esquerdo", "Channel mapping": "Mapeamento de canais", "Clip channel format": "Formato dos canais do clipe", "Custom mapping": "Mapeamento personalizado", "Modify clip: Audio channels": "Modificar clipe: canais de áudio",
  Mix: "Mistura", Off: "Desligado", "Could not split to mono": "Não foi possível dividir em mono", "Audio channels not changed": "Canais de áudio não alterados", "This source has": "Esta origem tem",

  // tarefas em segundo plano
  Completed: "Concluído", "Background tasks": "Tarefas em segundo plano", Pause: "Pausar", Resume: "Retomar", "Clear finished tasks": "Limpar tarefas concluídas", "Loading tasks…": "Carregando tarefas…",
  "Exports, proxies, renders, transcription, speaker detection, imports and analysis show up here while they run.": "Exportações, proxies, processamentos, transcrição, detecção de falantes, importações e análises aparecem aqui enquanto rodam.",

  // verificação de legendas
  Limits: "Limites", "Max chars/sec": "Máx. de caracteres/s", "Max words/min": "Máx. de palavras/min", "Caption issues": "Problemas nas legendas", "Max seconds": "Máx. de segundos", "Max rows": "Máx. de linhas",
  "No captions to check. Generate or import captions first.": "Não há legendas para verificar. Gere ou importe legendas antes.", "Show errors only": "Mostrar só os erros", "Min seconds": "Mín. de segundos", "Min gap (frames)": "Intervalo mín. (quadros)",
  "Max chars/row": "Máx. de caracteres/linha", "Errors only": "Só erros", "Caption track to check": "Trilha de legenda a verificar",
  "Translation failed": "A tradução falhou", "Caption translation": "Tradução de legendas", "Translate to": "Traduzir para", "From (en…)": "De (en…)", "Target language": "Idioma de destino",
  "The translation is kept out of the picture so languages do not overlap. Use Show this track in the picture to display it. Undo removes the new track.": "A tradução fica fora da imagem para os idiomas não se sobreporem. Use “Mostrar esta trilha na imagem” para exibi-la. Desfazer remove a trilha nova.",
  "Translation cancelled": "Tradução cancelada", "Source language": "Idioma de origem", "Nothing was added.": "Nada foi adicionado.", "Open captions": "Legendas abertas",
  Untitled: "Sem título", "Clip marker list": "Lista de marcadores do clipe", "Marker name": "Nome do marcador",

  // velocidade
  Duration: "Duração", "Maintain audio pitch": "Manter o tom do áudio", "Ripple edit, shifting trailing clips": "Edição em cascata, deslocando os clipes seguintes", "Speed (%)": "Velocidade (%)", "Speed percent": "Porcentagem da velocidade",
  "Speed/Duration blocked": "Velocidade/duração bloqueada", "Reverse speed": "Inverter a velocidade", "Clip speed / duration": "Velocidade / duração do clipe",

  // colaboração
  "Invite people": "Convidar pessoas", "Starts a room from the open project. You get an editor link and a view-only link.": "Cria uma sala a partir do projeto aberto. Você recebe um link de edição e um só de visualização.",
  "Shown to collaborators": "Mostrado aos colaboradores", "Paste an invite link": "Cole um link de convite", "Join session": "Entrar na sessão", "Bin to lock": "Pasta a travar", Release: "Liberar", "Choose a bin…": "Escolha uma pasta…",
  "Join with an invite link": "Entrar com um link de convite", "Invite link": "Link de convite", "Start session": "Iniciar sessão", "Invite link copied": "Link de convite copiado", "Soft locks": "Travas leves", "Lock active sequence": "Travar a sequência ativa",
  "Lock a bin or the active sequence while you work in it. Others can still look, but their edits to it are refused until you release it (locks also expire after two idle minutes).": "Trave uma pasta ou a sequência ativa enquanto trabalha nela. Os outros ainda podem ver, mas as edições deles nela são recusadas até você liberar (as travas também expiram após dois minutos parado).",
  "Lock bin": "Travar pasta", "Collaboration server": "Servidor de colaboração", "Edit this project together in real time. Media files are not uploaded: each person links their own copy of the footage.": "Edite este projeto em conjunto em tempo real. Os arquivos de mídia não são enviados: cada pessoa vincula a própria cópia das gravações.",
  "Anyone with a link can join, so share it only with people you trust. The key lives after the # and is never sent to a web server.": "Qualquer pessoa com o link pode entrar, então compartilhe só com quem você confia. A chave fica depois do # e nunca é enviada a um servidor da web.",
  "Collaboration started": "Colaboração iniciada", "Take over": "Assumir", "Leave session": "Sair da sessão", "You keep your copy of the project.": "Você fica com a sua cópia do projeto.",
  "You were invited to a shared project. Joining replaces the project you have open (it is saved first).": "Você foi convidado para um projeto compartilhado. Entrar substitui o projeto que você tem aberto (ele é salvo antes).",
  Viewer: "Espectador", "Left the session": "Saiu da sessão", "This invite connects to a different server:": "Este convite conecta a outro servidor:", "Share an invite link to bring people in.": "Compartilhe um link de convite para trazer pessoas.",
  "Nothing is locked.": "Nada está travado.", "Share this project": "Compartilhar este projeto", "Could not copy the link": "Não foi possível copiar o link", "Not now": "Agora não", "View only": "Só visualizar",
  "People in this project": "Pessoas neste projeto",

  // comentários
  "Write a reply": "Escreva uma resposta", Save: "Salvar", "Edit comment": "Editar comentário", "Comment list": "Lista de comentários", Replies: "Respostas", "No comments match.": "Nenhum comentário encontrado.", Reply: "Responder",

  // comprimir
  "Compression failed — try a lighter setting.": "A compressão falhou: tente uma configuração mais leve.", "Compression mode": "Modo de compressão", "Compression progress": "Andamento da compressão", "Compression quality": "Qualidade da compressão",
  "Best quality": "Melhor qualidade", "Target file size": "Tamanho do arquivo desejado", "Enter a size greater than 0 MB.": "Digite um tamanho maior que 0 MB.", "Video file": "Arquivo de vídeo", Quality: "Qualidade", Strong: "Forte",
  "Custom target size": "Tamanho desejado personalizado", "Close dialog": "Fechar a janela", "Finishing previous cancellation…": "Concluindo o cancelamento anterior…", "Custom target size (MB)": "Tamanho desejado personalizado (MB)",
  "Estimated output": "Saída estimada", "Compress a video by quality or target file size.": "Comprima um vídeo por qualidade ou pelo tamanho desejado do arquivo.", "Target size": "Tamanho desejado", "Compress Video": "Comprimir vídeo",
  "Couldn't read that video — try a different file.": "Não foi possível ler esse vídeo: tente outro arquivo.", Balanced: "Equilibrado", Smallest: "Menor", Compress: "Comprimir", "Remove video": "Remover o vídeo",

  // proxies
  "Manage presets…": "Gerenciar predefinições…", "Proxy preset": "Predefinição de proxy", "Also use it as this project's preset for new imports": "Usar também como predefinição deste projeto nas próximas importações",
  "Create Proxies": "Criar proxies", "Proxies are for editing only. Exports always read the full-resolution media.": "Os proxies servem só para editar. As exportações sempre leem a mídia na resolução original.", "Create proxies": "Criar proxies", "Use as the project's preset": "Usar como predefinição do projeto",

  // proporção diferente
  "Video Dimensions": "Dimensões do vídeo", "Match Video": "Igualar ao vídeo", "Current Project": "Projeto atual", "Aspect Ratio:": "Proporção:",
  "Match the project dimensions to this video for a clean fit, or keep the current canvas. Your video will be placed at its original size so you can resize it freely.": "Iguale as dimensões do projeto às deste vídeo para um encaixe limpo, ou mantenha a tela atual. O vídeo será colocado no tamanho original para você redimensionar à vontade.",
  "The video you're adding has different dimensions than your current project settings.": "O vídeo que você está adicionando tem dimensões diferentes das configurações atuais do projeto.", "Keep Current": "Manter o atual",
  "Match Video Dimensions?": "Igualar às dimensões do vídeo?", "Scale graphics to new frame size": "Ajustar os gráficos ao novo tamanho do quadro",
  "Titles, text, shapes and templates keep their proportion to the frame. Match Video and the scaling are one undo step.": "Títulos, textos, formas e modelos mantêm a proporção em relação ao quadro. Igualar ao vídeo e o ajuste valem como um único desfazer.",

  // interface do editor
  "Initializing editor…": "Iniciando o editor…", Inspector: "Inspetor", "Resize chat panel": "Redimensionar o painel de chat", Multicam: "Multicâmera", Timeline: "Linha do tempo", "Multicam source": "Origem multicâmera",
  "Editor workspace": "Área de trabalho do editor", "Keyframe Editor": "Editor de quadros-chave", "Loading keyframes…": "Carregando quadros-chave…", "Audio channels": "Canais de áudio", "Source audio channels": "Canais de áudio de origem",
  "Loading mixer…": "Carregando o mixer…", "Edit selected clip · trim, captions, audio & effects": "Editar o clipe selecionado · cortes, legendas, áudio e efeitos", "Loading mobile tools": "Carregando as ferramentas do celular",
  "Back to timeline": "Voltar à linha do tempo", "The editor couldn't start": "O editor não conseguiu iniciar", "Try again": "Tentar de novo", "Loading AI Editor…": "Carregando o editor com IA…", Stage: "Palco",

  // barra de menus (dicas)
  "Audio channels applies to the selected clips.": "Canais de áudio vale para os clipes selecionados.", "Delete a saved workspace": "Excluir uma área de trabalho salva", "Edit this project live with other people": "Edite este projeto ao vivo com outras pessoas",
  "Reset onboarding": "Refazer a introdução", "Welcome & Setup…": "Boas-vindas e configuração…", "Speed, duration, reverse and pitch for the selected clips, with ripple": "Velocidade, duração, inversão e tom dos clipes selecionados, com ajuste em cascata",
  "Write the captions into an exported MP4 / MOV video stream (H.264 SEI), no re-encode": "Grava as legendas dentro do fluxo de vídeo MP4 / MOV exportado (H.264 SEI), sem recodificar",
  "Write the project to a new file and keep working in it": "Grava o projeto em um arquivo novo e continua trabalhando nele", "Project Manager…": "Gerenciador de projetos…", "Learn OpenReel…": "Aprender o editor…",
  "Remove noise and room reverb from the selected dialogue, on this device": "Remove ruído e eco da sala do diálogo selecionado, neste dispositivo", "Keep a named snapshot you can restore later": "Guarda uma cópia com nome que você pode restaurar depois",
  "Remove the late reverb tail from the selected dialogue, on this device": "Remove a cauda final do eco do diálogo selecionado, neste dispositivo", "Map source channels: left only, swap, mono, stereo, 5.1": "Mapear canais de origem: só esquerdo, trocar, mono, estéreo, 5.1",
  "Reduce Reverb applies to the selected dialogue clips.": "Reduzir o eco vale para os clipes de diálogo selecionados.", "Collect or consolidate the project and its media into a new folder": "Reúne o projeto e suas mídias em uma pasta nova",
  "Could not open project": "Não foi possível abrir o projeto", "Back to": "Voltar para", "Delete workspace": "Excluir área de trabalho", "Connect an AI Agent…": "Conectar um agente de IA…",
  "Enhance Speech applies to the selected dialogue clips.": "Melhorar a fala vale para os clipes de diálogo selecionados.", "Install effect plugins (.orplugin)": "Instalar plugins de efeitos (.orplugin)",

  // começo do projeto
  "Start your project": "Comece seu projeto", "Current format:": "Formato atual:", "Project format": "Formato do projeto", 
  "Could not update the project format. Try again.": "Não foi possível atualizar o formato do projeto. Tente de novo.", "Or drop footage anywhere to match its format": "Ou solte um vídeo em qualquer lugar para usar o formato dele",
  "Portrait feed": "Feed vertical", "Create project": "Criar projeto", "Pick a format. You can change it any time in Settings.": "Escolha um formato. Você pode mudar quando quiser nas Configurações.", "Feed posts": "Posts de feed", "YouTube, desktop": "YouTube, computador",

  // codificador e transmissão
  Auto: "Automático", Encoder: "Codificador", "Tracks 3-": "Trilhas 3-", "Interlaced, top field first (1080i)": "Entrelaçado, campo superior primeiro (1080i)", "Stereo mix (one 2-channel track)": "Mixagem estéreo (uma trilha de 2 canais)",
  "XDCAM HD422 and AVC-Intra 100 in MXF OP1a, MXF OP-Atom, per-channel mono audio tracks and a start timecode are written by the OpenReel desktop app. In the browser, export H.264 / MP4.": "XDCAM HD422 e AVC-Intra 100 em MXF OP1a, MXF OP-Atom, trilhas de áudio mono por canal e timecode inicial só saem pelo aplicativo de computador. No navegador, exporte em H.264 / MP4.",
  "Broadcast delivery": "Entrega para TV",
};
