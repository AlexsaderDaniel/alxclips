/** Tradução do editor, parte B: exportação (opções, fila, imagem), gráficos essenciais e as primeiras seções do inspetor (camadas de ajuste, áudio, legendas, transições). */
export const MORE_B: Record<string, string> = {
  // entrega para TV
  "Broadcast delivery needs the desktop app": "Entrega para TV exige o aplicativo de computador", "Extra audio tracks": "Trilhas de áudio extras", Progressive: "Progressivo", "MXF wrapper": "Contêiner MXF", Scan: "Varredura",
  "Writes name_V01.mxf for the picture and name_A01.mxf, name_A02.mxf... for each mono audio track beside the chosen file name.": "Grava nome_V01.mxf para a imagem e nome_A01.mxf, nome_A02.mxf... para cada trilha de áudio mono, ao lado do nome de arquivo escolhido.",
  "Start timecode": "Timecode inicial", "Audio tracks": "Trilhas de áudio", "OP-Atom (one file per track)": "OP-Atom (um arquivo por trilha)", "Tracks 1 and 2 carry the stereo mix (left, right).": "As trilhas 1 e 2 levam a mixagem estéreo (esquerda, direita).",
  Silence: "Silêncio", "OP1a (one file)": "OP1a (um arquivo)", "Stems (Dialogue, Music, FX, Ambience)": "Stems (Diálogo, Música, Efeitos, Ambiente)",

  // legendas na exportação
  "Subtitle track": "Trilha de legenda", "This project has no captions. Add or import captions to burn them in, write sidecar files or embed them.": "Este projeto não tem legendas. Adicione ou importe legendas para gravá-las na imagem, gerar arquivos separados ou embuti-las.",
  "Sidecar file": "Arquivo separado", "Per caption track: draw it into the picture, write a sidecar file next to the video, or embed a subtitle track.": "Por trilha de legenda: desenhar na imagem, gerar um arquivo separado ao lado do vídeo ou embutir uma trilha de legenda.", Embedded: "Embutida",

  // janela de exportação
  "Save video": "Salvar vídeo", "96 kHz": "96 kHz", Codecs: "Codecs", "Color and HDR": "Cor e HDR", "Color / HDR": "Cor / HDR", "WebM cannot carry 5.1. Choose MP4 or MOV, or a stereo downmix.": "O WebM não suporta 5.1. Escolha MP4 ou MOV, ou uma mixagem estéreo.",
  "Codec profile": "Perfil do codec", "Quality & encoding": "Qualidade e codificação", "Export benchmark progress": "Andamento do teste de desempenho da exportação", "Export platform": "Plataforma de exportação", "Vertical 1080p": "Vertical 1080p",
  "Choose a ready-made preset or fine-tune every setting.": "Escolha uma predefinição pronta ou ajuste cada configuração.", "Export section": "Seção de exportação", "Choose a file location": "Escolher onde salvar o arquivo",
  "Choose a file location to stream large exports straight to disk.": "Escolha onde salvar para gravar exportações grandes direto no disco.", "True-peak ceiling (dBTP)": "Limite do pico real (dBTP)", "Export mode": "Modo de exportação",
  "Control the video, encoding, and audio settings for this file.": "Controle as configurações de vídeo, codificação e áudio deste arquivo.", "Add to queue": "Adicionar à fila", "Trim a little": "Reduzir um pouco", "Constant quality": "Qualidade constante",
  "Container, codec, resolution, and frame rate": "Contêiner, codec, resolução e taxa de quadros", "Export as H.264 anyway": "Exportar em H.264 mesmo assim", "HQ (8-bit 4:2:2)": "HQ (8 bits 4:2:2)", "Rate control": "Controle de taxa",
  "HQX (10-bit 4:2:2)": "HQX (10 bits 4:2:2)", "Close export dialog": "Fechar a janela de exportação", "Quality Mode": "Modo de qualidade", "Quick Export": "Exportação rápida",
  "Add clips to the timeline to estimate a compressed size.": "Adicione clipes à linha do tempo para estimar o tamanho comprimido.", "Compatible with this container": "Compatível com este contêiner", "Upscaling quality": "Qualidade da ampliação",
  "Reduce by": "Reduzir em", "Use previews": "Usar prévias", "Re-encode your project to a smaller file. Pick a quality tier, or a target size for sharing on email, WhatsApp, or Discord.": "Recodifique o projeto em um arquivo menor. Escolha um nível de qualidade ou um tamanho desejado para compartilhar por e-mail, WhatsApp ou Discord.",
  Recommended: "Recomendado", "Export Video": "Exportar vídeo", "Benchmark failed:": "O teste de desempenho falhou:", Timecode: "Timecode", "Benchmark in progress…": "Teste de desempenho em andamento…",
  "Best used when exporting above the project resolution. It adds processing time.": "Melhor quando a exportação é maior que a resolução do projeto. Aumenta o tempo de processamento.", "Best of both": "O melhor dos dois", "Download to this device": "Baixar para este dispositivo",
  "H.265 (HEVC)": "H.265 (HEVC)", "128 kbps": "128 kbps", "Audio format": "Formato do áudio", "Match source": "Igual à origem", Better: "Melhor", "Enhance quality with upscaling": "Melhorar a qualidade com ampliação",
  "Measures the mix (ITU-R BS.1770-4), sets the gain, and limits true peaks to the ceiling.": "Mede a mixagem (ITU-R BS.1770-4), ajusta o ganho e limita os picos reais ao teto.", "422 HQ": "422 HQ", "Stereo downmix": "Mixagem estéreo",
  "422 LT": "422 LT", "Encoding mode": "Modo de codificação", Max: "Máx.", "Max bitrate (kbps)": "Taxa máxima (kbps)", "Write alpha channel (transparent background)": "Gravar o canal alfa (fundo transparente)",
  "Audio bitrate": "Taxa do áudio", "256 kbps": "256 kbps", "Write alpha channel": "Gravar o canal alfa", "Keep your canvas size and frame rate": "Manter o tamanho da tela e a taxa de quadros", "LUFS, with a ceiling from -20 to 0 dBTP.": "LUFS, com teto de -20 a 0 dBTP.",
  "Smallest file": "Menor arquivo", "Hardware accelerated": "Acelerado por hardware", DNxHR: "DNxHR", "320 kbps": "320 kbps", "HDR output unavailable.": "Saída HDR indisponível.", "Smart render when possible": "Renderização inteligente quando possível",
  "192 kbps": "192 kbps", "Marked In/Out": "Entrada/saída marcadas", Smaller: "Menor", "HDR10 (PQ, BT.2020)": "HDR10 (PQ, BT.2020)", "AVC-Intra 100": "AVC-Intra 100", "Will encode H.264 without transparency.": "Vai codificar em H.264 sem transparência.",
  "Back to export summary": "Voltar ao resumo da exportação",
  "The sequence is set to Rec.2020 (half-float HDR working mode): it is rendered in scene-linear Rec.2020, then tone-mapped to an SDR file tagged BT.2020 primaries.": "A sequência está em Rec.2020 (modo de trabalho HDR de meia precisão): é renderizada em Rec.2020 linear e depois convertida por mapeamento de tons para um arquivo SDR com primárias BT.2020.",
  "Square 1080": "Quadrado 1080", "Smaller File": "Arquivo menor", "Balance output quality, speed, and file size": "Equilibre qualidade, velocidade e tamanho do arquivo", "Select a preset to see its estimated size and export time.": "Selecione uma predefinição para ver o tamanho e o tempo estimados.",
  "HLG (BT.2020)": "HLG (BT.2020)", "Burn in timecode": "Gravar o timecode na imagem", "Burn-in position": "Posição do timecode na imagem", "Target must be between": "O alvo deve ficar entre", "Enhance quality": "Melhorar a qualidade",
  "Browser safety limits will export this video at": "Os limites de segurança do navegador vão exportar este vídeo em", Format: "Formato", "Get accurate estimate": "Obter estimativa precisa",
  "5.1 surround (6 channels, 384 kbps or more)": "Surround 5.1 (6 canais, 384 kbps ou mais)", "Target bitrate (VBR, 1-pass)": "Taxa alvo (VBR, 1 passada)", "Normalize to target loudness": "Normalizar para o volume alvo",
  "For Your Video": "Para o seu vídeo", "Bitrate (kbps)": "Taxa de bits (kbps)", Codec: "Codec", "Integrated (LUFS)": "Integrado (LUFS)", "Burn-in timecode source": "Origem do timecode gravado", Target: "Alvo", Estimate: "Estimativa",
  "Source file (topmost clip)": "Arquivo de origem (clipe de cima)", "Browser limit: exports at": "Limite do navegador: exporta em", "Draws the": "Desenha o", Sharpening: "Nitidez", "Sharpen exports above the source resolution": "Aumentar a nitidez nas exportações acima da resolução de origem",
  "422 Proxy": "422 Proxy", "4444 XQ": "4444 XQ", "Show device export estimate details": "Mostrar detalhes da estimativa de exportação do dispositivo", "44.1 kHz": "44,1 kHz", "Custom Settings": "Configurações personalizadas",
  "444 (10-bit 4:4:4)": "444 (10 bits 4:4:4)", "48 kHz": "48 kHz", "LB (proxy)": "LB (proxy)", "Browse presets": "Ver predefinições", "Format, sample rate, and bitrate": "Formato, taxa de amostragem e taxa de bits",
  "XDCAM HD422 (50 Mb/s)": "XDCAM HD422 (50 Mb/s)", "Testing...": "Testando...", "Custom export": "Exportação personalizada", "Sequence to export": "Sequência a exportar", Current: "Atual",
  "(no change).": "(sem alteração).", "Metadata the player uses to level the programme. Auto writes the loudness target when normalising, else": "Metadados que o reprodutor usa para nivelar o programa. Automático grava o volume alvo ao normalizar; senão",
  "Dialogue level (dialnorm, dB)": "Nível do diálogo (dialnorm, dB)",

  // predefinições de exportação
  "Import presets file": "Importar arquivo de predefinições", "Confirm delete": "Confirmar exclusão", "New preset name": "Nome da nova predefinição", 'Delete "': 'Excluir "', "Apply name": "Aplicar o nome", '"? This cannot be undone.': '"? Isso não pode ser desfeito.',
  "Save current settings": "Salvar as configurações atuais", "Saved from export settings": "Salvo das configurações de exportação", "Rename preset": "Renomear a predefinição", Rename: "Renomear", "Keep preset": "Manter a predefinição",
  "Complete the export settings (for example the bitrate) to save them.": "Complete as configurações de exportação (por exemplo, a taxa de bits) para salvá-las.", "Preset name": "Nome da predefinição", "Video export": "Exportação de vídeo",

  // fila de exportação
  "Queue is paused. A running export finishes before the queue stops.": "A fila está pausada. Uma exportação em andamento termina antes de a fila parar.", "Add stems to queue": "Adicionar stems à fila", "Start queue": "Iniciar a fila",
  "No bus carries audio yet. Add a bus (the Dialogue / Music / FX preset in the Audio Mixer) and route tracks into it.": "Nenhum barramento leva áudio ainda. Adicione um barramento (a predefinição Diálogo / Música / Efeitos no mixer de áudio) e direcione trilhas para ele.",
  "Close export queue": "Fechar a fila de exportação", "Export jobs": "Tarefas de exportação", "Use Add to queue in the Export dialog. Each job renders the project as it was when you added it.": "Use “Adicionar à fila” na janela de exportação. Cada tarefa processa o projeto como ele estava quando você a adicionou.",
  "Bit depth": "Profundidade de bits", "Pause queue": "Pausar a fila", Stems: "Stems", "Clear finished jobs": "Limpar tarefas concluídas", "Buses to export": "Barramentos a exportar", "Export stems": "Exportar stems",
  "Audio stems": "Stems de áudio", "Stems to export": "Stems a exportar", "Split stems by": "Dividir stems por",

  // exportar imagem
  "Exporting the marked In/Out only.": "Exportando só o trecho de entrada/saída marcado.", "Export cancelled.": "Exportação cancelada.", "File name pattern": "Padrão do nome do arquivo", Loop: "Repetição", "Palette colours (2-256)": "Cores da paleta (2-256)",
  "Still export type": "Tipo de exportação de imagem", Forever: "Para sempre", "A set number of times": "Um número definido de vezes", "Animated GIF": "GIF animado", "Cancel image export": "Cancelar a exportação da imagem", "Frame rate (1-50 fps)": "Taxa de quadros (1-50 qps)",
  "JPEG quality (1-100)": "Qualidade JPEG (1-100)", "Image sequence (PNG / JPEG)": "Sequência de imagens (PNG / JPEG)", "Play once": "Reproduzir uma vez", Plays: "Reproduções", "Width (px)": "Largura (px)", "Start number": "Número inicial", "PNG (lossless)": "PNG (sem perdas)",

  // gráficos essenciais
  Font: "Fonte", "Essential Graphics": "Gráficos essenciais", "Control name (optional)": "Nome do controle (opcional)", "Not pinned": "Não fixado", "Distribute vertically": "Distribuir na vertical", "Distribute horizontally": "Distribuir na horizontal",
  "No templates in this category yet.": "Ainda não há modelos nesta categoria.", "Control name": "Nome do controle", "Nothing exposed yet.": "Nada exposto ainda.",
  "OpenReel templates (.openreel-template) and Premiere Motion Graphics Templates (.mogrt).": "Modelos do editor (.openreel-template) e modelos de gráficos animados do Premiere (.mogrt).", "Import template…": "Importar modelo…",
  "Video frame": "Quadro do vídeo", Pin: "Fixar", "End edge": "Borda final", Width: "Largura", "X position": "Posição X", "Font size": "Tamanho da fonte", Controls: "Controles", Layers: "Camadas", Intro: "Abertura", "New text": "Novo texto",
  "Y position": "Posição Y", "Layer geometry": "Geometria da camada", Shape: "Forma", "Image too large": "Imagem grande demais", "Add layer": "Adicionar camada", "Image not added": "Imagem não adicionada", Browse: "Procurar",
  "Align horizontal centers": "Alinhar os centros na horizontal", Centre: "Centro", Height: "Altura", "Image…": "Imagem…", "Show / hide layer": "Mostrar / ocultar camada", "Fill color": "Cor de preenchimento", "Template category": "Categoria do modelo",
  "Select a graphic on the timeline to edit its layers, align and pin them, and choose which properties become controls.": "Selecione um gráfico na linha do tempo para editar as camadas, alinhar e fixá-las e escolher quais propriedades viram controles.",
  "Select a layer to edit its position, pinning and exposed controls.": "Selecione uma camada para editar a posição, a fixação e os controles expostos.", "Tint color": "Cor de matiz", "Template imported": "Modelo importado",
  "Template images are limited to 2 MB.": "As imagens do modelo são limitadas a 2 MB.", "Template not imported": "Modelo não importado", "Align and distribute": "Alinhar e distribuir", "Align bottom": "Alinhar embaixo",
  "Select text, shape or SVG clips on the timeline, then group them into one graphic with controls": "Selecione clipes de texto, forma ou SVG na linha do tempo e agrupe em um gráfico só, com controles", "Stroke width": "Espessura do contorno",
  "Stroke color": "Cor do contorno", "Align vertical centers": "Alinhar os centros na vertical", "Expose controls": "Expor controles", "Expose as control": "Expor como controle", "Exposed controls": "Controles expostos", "Align top": "Alinhar no topo",
  "That file could not be read as a PNG, JPEG, WebP or GIF image.": "Esse arquivo não pôde ser lido como imagem PNG, JPEG, WebP ou GIF.", Group: "Agrupar", "Responsive design": "Design responsivo", "Align right": "Alinhar à direita",
  "Text color": "Cor do texto", "Start edge": "Borda inicial", "Align left": "Alinhar à esquerda",
  "Linked composition: edits made in its window update every instance.": "Composição vinculada: as edições feitas na janela dela atualizam todas as ocorrências.", "Save as template…": "Salvar como modelo…",
  "Turn the layers into ordinary clips you can edit one by one": "Transforma as camadas em clipes comuns que você edita um a um", "Rendered linked composition": "Composição vinculada processada",
  "The composition was edited after this render, so the picture is out of date.": "A composição foi editada depois deste processamento, então a imagem está desatualizada.", "Export .openreel-template": "Exportar .openreel-template", "Template name": "Nome do modelo",
  "Ungroup layers": "Desagrupar camadas", "This clip is the rendered picture of the composition. Restore Unrendered brings the live layers back so you can edit them again.": "Este clipe é a imagem processada da composição. “Restaurar sem processar” traz as camadas de volta para você editá-las de novo.",
  "Restore Unrendered": "Restaurar sem processar", "Open composition": "Abrir composição", "Unlink from composition": "Desvincular da composição", "Remove every keyframe and keep the current value": "Remover todos os quadros-chave e manter o valor atual",
  "Motion Graphics Template import report": "Relatório de importação do modelo de gráficos animados", "Dismiss import report": "Dispensar o relatório de importação", "Import report items": "Itens do relatório de importação",
  "Letterbox 2.39": "Letterbox 2,39", "Progress bar": "Barra de progresso", "Frame border": "Borda do quadro", "Follow callout": "Destaque que acompanha",

  // camadas de ajuste e mistura
  "Hue Rotate": "Girar matiz", Exclusion: "Exclusão", Overlay: "Sobreposição", Normal: "Normal", "Adjustment Layers": "Camadas de ajuste", "Track Layers (": "Camadas da trilha (", "Warm / Cool": "Quente / Frio", Feather: "Suavizar borda",
  "Other Layers": "Outras camadas", Grayscale: "Tons de cinza", Before: "Antes", Difference: "Diferença", "Blend mode": "Modo de mistura", Size: "Tamanho", "Soft Light": "Luz suave", Start: "Início", "Color Dodge": "Subexposição de cor",
  Luminosity: "Luminosidade", "Hard Light": "Luz direta", "Green / Magenta": "Verde / Magenta", Multiply: "Multiplicar", "Non-destructive effects on clips below": "Efeitos não destrutivos nos clipes abaixo", Screen: "Tela", "Film Grain": "Granulado de filme",
  Midpoint: "Ponto médio", "Blend Mode": "Modo de mistura", Darken: "Escurecer", Amount: "Quantidade", "Color Burn": "Superexposição de cor", "Apply color, effects to all clips below": "Aplicar cor e efeitos a todos os clipes abaixo",
  "Effects (": "Efeitos (", "Add Adjustment Layer": "Adicionar camada de ajuste", Radius: "Raio", Effect: "Efeito", Lighten: "Clarear", "Linear Dodge": "Subexposição linear",
  "No clip selected": "Nenhum clipe selecionado", Blending: "Mistura", "Blend Opacity": "Opacidade da mistura",

  // alinhamento
  "Align Right": "Alinhar à direita", "Align Bottom": "Alinhar embaixo", Horizontal: "Horizontal", "Center on Canvas": "Centralizar na tela", "Align Left": "Alinhar à esquerda", "Align Top": "Alinhar no topo",
  "Center Horizontally": "Centralizar na horizontal", "Center Vertically": "Centralizar na vertical", Vertical: "Vertical",

  // canais, redução automática de música, efeitos de áudio
  "Modify…": "Modificar…", "Choose which source channels the clip plays: left only, swap, mono or 5.1.": "Escolha quais canais de origem o clipe reproduz: só esquerdo, trocados, mono ou 5.1.",
  Subtle: "Sutil", "Detection Threshold": "Limite de detecção", "Automatically reduces music volume when voice is detected": "Reduz o volume da música automaticamente quando detecta voz", "Auto-lower music when speech plays": "Baixar a música sozinho quando há fala",
  Podcast: "Podcast", "Volume Reduction": "Redução de volume", "Ducking Applied": "Redução aplicada", "How fast volume returns after voice stops": "Com que rapidez o volume volta depois que a voz para", "How much to lower background music": "Quanto baixar a música de fundo",
  "Ducking Presets": "Predefinições de redução", "How fast volume drops when voice starts": "Com que rapidez o volume cai quando a voz começa", "Timing Controls": "Controles de tempo", "Add another audio or video track with speech to use as trigger": "Adicione outra trilha de áudio ou vídeo com fala para usar como gatilho",
  Aggressive: "Agressivo", "Hold Time": "Tempo de espera", Attack: "Ataque", "Trigger Source (Voice Track)": "Origem do gatilho (trilha de voz)", Moderate: "Moderado", "Audio Ducking": "Redução automática do áudio",
  "Voice level that triggers ducking": "Nível de voz que dispara a redução", "Minimum time to stay ducked between words": "Tempo mínimo com volume reduzido entre as palavras",
  Ratio: "Razão", Compressor: "Compressor", Reverb: "Reverberação", "Failed to initialize AudioBridgeEffects:": "Falha ao iniciar os efeitos de áudio:", "Wet Level": "Nível do efeito", Feedback: "Retroalimentação", Delay: "Atraso", Equalizer: "Equalizador",
  "Wet/Dry": "Efeito/original", "Room Size": "Tamanho da sala", Damping: "Amortecimento", "Add to Timeline": "Adicionar à linha do tempo", "Save to Media": "Salvar na mídia", Download: "Baixar",

  // sincronizar com batidas
  "Sync Mode": "Modo de sincronia", Beats: "Batidas", Smart: "Inteligente", "Detect Beats": "Detectar batidas", "Beat detection progress": "Andamento da detecção de batidas", "Select tracks to sync to beats:": "Selecione as trilhas para sincronizar com as batidas:",
  "Beat Subdivision": "Subdivisão da batida", "Preview:": "Prévia:", "Cut every": "Cortar a cada", "Trim and arrange video clips in order so each cut lands on a music beat.": "Apara e organiza os clipes de vídeo em ordem para cada corte cair numa batida da música.",
  Downbeats: "Tempos fortes", "Re-analyze Beats": "Analisar as batidas de novo", "Preserve Duration": "Preservar a duração", "Sync Settings": "Configurações de sincronia", "One per Beat": "Um por batida", "BPM Detected": "BPM detectado",
  "Downbeats Only": "Só tempos fortes", "All Beats": "Todas as batidas", "No unlocked tracks with eligible clips found. Add video clips to the timeline first.": "Não há trilhas destravadas com clipes elegíveis. Adicione clipes de vídeo à linha do tempo antes.",
  "Uses each video clip once, starting at its current in point. Music stays in place. Choose at least two video clips for a sequence. Undo restores the original timing.": "Usa cada clipe de vídeo uma vez, a partir do ponto de entrada atual. A música fica onde está. Escolha pelo menos dois clipes de vídeo para uma sequência. Desfazer restaura o tempo original.",
  "Cut Video to Beats": "Cortar o vídeo nas batidas",

  // legendas automáticas
  "Stored in this browser after the first download. Media never leaves your device.": "Fica guardado neste navegador depois do primeiro download. A mídia nunca sai do seu dispositivo.", "Model quality": "Qualidade do modelo", "Local caption model": "Modelo de legendas local",
  "Next transcript page": "Próxima página da transcrição", "Highlight each word": "Destacar cada palavra", Next: "Próximo", Language: "Idioma", "Caption model download": "Download do modelo de legendas", "Cancel caption operation": "Cancelar a operação de legendas",
  "Select a connected video or audio clip first.": "Selecione antes um clipe de vídeo ou áudio conectado.", "Previous transcript page": "Página anterior da transcrição", "Transcript segments": "Trechos da transcrição", Page: "Página",
  "Speech model:": "Modelo de fala:", "Remove filler words (um, uh)": "Remover palavras de preenchimento (hum, é)", Previous: "Anterior", "Filler cleanup changes caption text only. Source audio stays unchanged.": "A limpeza de palavras de preenchimento muda só o texto da legenda. O áudio de origem não muda.",
  "Remove filler words from captions": "Remover palavras de preenchimento das legendas",

  // cortar silêncio
  "Silence removed": "Silêncio removido", "Cut failed": "O corte falhou", "Total Silence": "Silêncio total", "Applying cuts": "Aplicando os cortes", "Analysis failed": "A análise falhou", "Silence analysis failed:": "A análise de silêncio falhou:",
  "Analyzing dialogue": "Analisando o diálogo", "Cut Failed": "O corte falhou", "Analysis Failed": "A análise falhou", "Cut silence failed:": "O corte de silêncio falhou:", "Silence Removed": "Silêncio removido",
  "No silent sections found with current settings. Try lowering the threshold.": "Nenhum trecho silencioso encontrado com as configurações atuais. Tente baixar o limite.", "No Silence Detected": "Nenhum silêncio detectado", "Silent Sections Found": "Trechos silenciosos encontrados",

  // reenquadramento
  "Tracking Speed": "Velocidade do rastreamento", "Center Bias": "Preferência pelo centro", "Follow Subject": "Seguir o assunto", "Output:": "Saída:", Smoothing: "Suavização", "Aspect Ratio": "Proporção", "Platform Presets": "Predefinições de plataforma",
  "Failed to initialize auto-reframe:": "Falha ao iniciar o reenquadramento automático:", "Auto Reframe Applied": "Reenquadramento automático aplicado", "Auto Reframe Failed": "O reenquadramento automático falhou", "Auto-reframe failed:": "O reenquadramento automático falhou:",

  // remover fundo
  Transparent: "Transparente", "Blur Amount": "Quantidade de desfoque", "Background Removal Ready": "Remoção de fundo pronta", "Background Image": "Imagem de fundo", "Processing Failed": "O processamento falhou", "Background Color": "Cor de fundo",
  "Background removal is processed in real-time. For best results, export your video after previewing.": "A remoção de fundo é feita em tempo real. Para um resultado melhor, exporte o vídeo depois de ver a prévia.", "Background Removal Disabled": "Remoção de fundo desativada",
  "Background Mode": "Modo do fundo", "Edge Smoothing": "Suavização das bordas", "Choose Image": "Escolher imagem", "Failed to initialize background removal:": "Falha ao iniciar a remoção de fundo:", "Select replacement background color": "Selecionar a cor do novo fundo",
  "Effect will be applied during playback": "O efeito será aplicado durante a reprodução", "Could not enable background removal": "Não foi possível ativar a remoção de fundo", "Image loaded": "Imagem carregada",
  Roundness: "Arredondamento", Blacks: "Pretos", Highlights: "Realces", Whites: "Brancos", Shadows: "Sombras",
  "Failed to load AI model. Check your connection.": "Falha ao carregar o modelo de IA. Confira sua conexão.", "Text appears behind people in the video": "O texto aparece atrás das pessoas no vídeo", "Place Behind Subject": "Colocar atrás do assunto", "Loading AI model...": "Carregando o modelo de IA...",

  // editor de legendas
  "Find caption text": "Buscar texto da legenda", "Replace caption text with": "Trocar o texto da legenda por", "Find and replace captions": "Buscar e substituir legendas", "Caption placement failed": "Falha ao posicionar a legenda", "Match case": "Diferenciar maiúsculas",
  "Select a subtitle to edit its text, timing and style.": "Selecione uma legenda para editar o texto, o tempo e o estilo.", "Subtitle pages": "Páginas de legendas", Subtitles: "Legendas", "Timing and styling stay the same. Locked tracks are skipped.": "O tempo e o estilo continuam iguais. Trilhas travadas são ignoradas.",
  "Caption pages": "Páginas de legendas", "No captions match this search.": "Nenhuma legenda corresponde a esta busca.", "Previous subtitle page": "Página de legendas anterior", "Next subtitle page": "Próxima página de legendas", "Whole words": "Palavras inteiras",
  "Unlock caption tracks to change their layer order.": "Destrave as trilhas de legenda para mudar a ordem das camadas.", "Import SRT/VTT or transcribe the selected clip to create editable caption text.": "Importe SRT/VTT ou transcreva o clipe selecionado para criar texto de legenda editável.",
  "Maximum words per caption": "Máximo de palavras por legenda", "Replace with": "Substituir por", "Track locked": "Trilha travada", "Caption visibility": "Visibilidade das legendas", "Find and replace": "Buscar e substituir", "Clear search": "Limpar a busca",
  "Caption tracks are behind video. Bring them to the front so they are visible in your export.": "As trilhas de legenda estão atrás do vídeo. Traga-as para a frente para aparecerem na exportação.", "Find words in captions": "Buscar palavras nas legendas",

  // transições de clipe
  "Incoming Transition": "Transição de entrada", "Clip-to-clip transitions are available for timeline media clips.": "As transições entre clipes estão disponíveis para os clipes de mídia da linha do tempo.", Animation: "Animação",
  "Animation could not be applied": "Não foi possível aplicar a animação", Easing: "Suavização de movimento", Rotate: "Girar", "Ease In": "Entrada suave", "Outgoing Transition": "Transição de saída", "Outro Transition": "Transição final",
  "Ease In Out": "Entrada e saída suaves", Fade: "Esmaecer", "Slide Down": "Deslizar para baixo", "Clip-to-Clip Transitions": "Transições entre clipes", "Single-clip transitions are available for video and image clips.": "As transições de um só clipe estão disponíveis para clipes de vídeo e imagem.",
  "Iris Circle": "Íris circular", "Slide Right": "Deslizar para a direita", "Slide Left": "Deslizar para a esquerda", "Ease Out": "Saída suave", Linear: "Linear", "Apply Entry/Exit Animations": "Aplicar animações de entrada/saída",
  "From this clip into the next clip": "Deste clipe para o próximo", "Clip Animation Applied": "Animação do clipe aplicada", "Single-Clip Transitions": "Transições de um só clipe", "Iris Diamond": "Íris em losango", "Zoom In": "Aproximar",
};
