/** Tradução do editor, parte C: inspetor (cor, máscaras, animações de ênfase, rastreamento, multicâmera, ruído, biblioteca de sons). */
export const MORE_C: Record<string, string> = {
  // transições
  "From the project background into this clip": "Do fundo do projeto para este clipe", "Zoom Out": "Afastar", "From this clip into the project background": "Deste clipe para o fundo do projeto", "Animations Cleared": "Animações removidas",
  "No adjacent clips are available on this track.": "Não há clipes vizinhos nesta trilha.", "Iris Rect": "Íris retangular", "Intro Transition": "Transição de abertura", "Slide Up": "Deslizar para cima",
  "From the previous clip into this clip": "Do clipe anterior para este", "Iris Star": "Íris em estrela",

  // correção de cor
  Fluorescent: "Fluorescente", "Looks and LUTs": "Visuais e LUTs", "Set Basic Correction from the current frame": "Definir a correção básica a partir do quadro atual", Shade: "Sombra", "White Balance": "Balanço de branco",
  "White balance eyedropper": "Conta-gotas do balanço de branco", "Show video scopes": "Mostrar os medidores de vídeo", "White balance sample size": "Tamanho da amostra do balanço de branco", Curves: "Curvas", Tungsten: "Tungstênio",
  "Pause playback and make sure the Program monitor shows a frame.": "Pause a reprodução e confira se o monitor do programa mostra um quadro.", "Hue Curves": "Curvas de matiz", "Reset vignette": "Redefinir a vinheta", "Reset white balance": "Redefinir o balanço de branco",
  "Reset All": "Redefinir tudo", "Pick a neutral area on the Program monitor (Esc cancels)": "Escolha uma área neutra no monitor do programa (Esc cancela)",
  "Warm up cool shots or cool down warm ones. Tint corrects green or magenta casts.": "Esquente as cenas frias ou esfrie as quentes. O matiz corrige tons esverdeados ou magenta.", "Reset basic correction": "Redefinir a correção básica",
  "Color Wheels": "Rodas de cor", "Basic Correction": "Correção básica", "Processing order": "Ordem de processamento", "Auto Tone unavailable": "Tom automático indisponível", Daylight: "Luz do dia", "Video scopes": "Medidores de vídeo",
  Cloudy: "Nublado", "Color processing order": "Ordem de processamento da cor", "Loading looks and LUTs": "Carregando visuais e LUTs",
  "Drag to adjust color. Double-click to reset.": "Arraste para ajustar a cor. Clique duas vezes para redefinir.", "Gain (Highlights)": "Ganho (realces)", Midtones: "Meios-tons", "Lift (Shadows)": "Elevação (sombras)", "Gamma (Midtones)": "Gama (meios-tons)",
  "Grab still": "Capturar imagem", Reference: "Referência", Ungraded: "Sem correção", "Comparison reference": "Referência de comparação", Playhead: "Posição atual", "Comparison mode": "Modo de comparação", "Side by side": "Lado a lado", Still: "Imagem",
  "Split |": "Dividir |", "Split —": "Dividir —", "Crop Region:": "Área do corte:", "Position:": "Posição:", "Reset Crop": "Redefinir o corte", "Click to add point • Double-click to remove": "Clique para adicionar um ponto • Clique duas vezes para remover",

  // predefinições de efeitos
  "Keyframe timing": "Tempo dos quadros-chave", "Save effects as preset": "Salvar os efeitos como predefinição", "Preset file": "Arquivo de predefinições", Absolute: "Absoluto", Relative: "Relativo", "Import presets from JSON": "Importar predefinições de JSON",
  Replace: "Substituir", "Effect presets": "Predefinições de efeitos", "No presets saved": "Nenhuma predefinição salva", "Export presets as JSON": "Exportar predefinições como JSON",

  // animações de ênfase
  "Ken Burns": "Ken Burns", "Jelly-like squish effect": "Efeito de gelatina que amassa", Heartbeat: "Batimento cardíaco", "Focus Point": "Ponto de foco", "Focus Zoom": "Zoom no foco", "Focus Zoom Settings": "Configurações do zoom no foco",
  "Gentle scale breathing effect": "Efeito suave de respiração na escala", "Gentle floating motion": "Movimento suave de flutuação", Flicker: "Cintilar", "Hold Duration": "Tempo de permanência", Flash: "Flash",
  "Emphasis animations play while the clip is visible (not during entry/exit)": "As animações de ênfase rodam enquanto o clipe está visível (não na entrada/saída)", Jello: "Gelatina", Intensity: "Intensidade", Float: "Flutuar",
  "Slow pan to the left": "Movimento lento para a esquerda", "Continuous rotation": "Rotação contínua", Tada: "Tcharam", "Slow tilting motion": "Movimento lento de inclinação", "Slow pan upward": "Movimento lento para cima",
  "Slow pan to the right": "Movimento lento para a direita", "Slow pan downward": "Movimento lento para baixo", Pulse: "Pulsar", "Double-beat pulse like a heart": "Pulso de batida dupla, como um coração", "Zoom to point and back": "Aproxima de um ponto e volta",
  "Bouncing up and down": "Quica para cima e para baixo", Shake: "Tremer", Breathe: "Respirar", "Pan Left": "Mover para a esquerda", "Slow, calming scale effect": "Efeito lento e calmo de escala", "Pan Right": "Mover para a direita", Spin: "Girar",
  "Opacity pulsing effect": "Efeito de opacidade pulsando", "Pan Down": "Mover para baixo", "Start Time": "Tempo inicial", "Stretchy rubber effect": "Efeito de borracha elástica", "Pendulum-like rotation": "Rotação de pêndulo", Swing: "Balançar",
  "Pan Up": "Mover para cima", "Slow zoom with pan": "Zoom lento com movimento", "Attention-grabbing wiggle": "Balanço que chama atenção", "Quick side-to-side shake": "Tremida rápida de um lado para o outro", "Wave-like motion": "Movimento de onda",
  Wobble: "Cambalear", "Scale and opacity pulse": "Pulso de escala e opacidade", "Scale in and out": "Escala que entra e sai", Vibrate: "Vibrar", Wave: "Onda", "Wobbling with rotation": "Cambaleio com rotação", "Zoom Scale": "Escala do zoom",
  "Reset to full clip": "Voltar ao clipe inteiro", "Rubber Band": "Elástico", "X Position": "Posição X", "Y Position": "Posição Y", "Zoom Pulse": "Pulso de zoom", "Random small movements": "Pequenos movimentos aleatórios", Timing: "Tempo",
  "Random visibility flicker": "Cintilação aleatória de visibilidade", "Clip:": "Clipe:", Tilt: "Inclinar", "Loop Animation": "Animação em repetição",

  // melhorar fala e som essencial
  "Enhanced preview": "Prévia melhorada", Discard: "Descartar", "Enhanced - edit below then Generate": "Melhorado: edite abaixo e depois gere", "Speech / Background": "Fala / Fundo", "Enhance Speech": "Melhorar a fala",
  "Enhancing speech…": "Melhorando a fala…", "Enhance Speech could not run": "Não foi possível melhorar a fala", "Remove Enhance Speech": "Remover a melhora da fala", "Before / After": "Antes / Depois", "Hear Enhanced": "Ouvir melhorado", "Hear Original": "Ouvir original",
  "Reduce rumble": "Reduzir o ruído grave", "For hum, clicks and sibilance use Audio repair below.": "Para zumbido, estalos e chiados use o reparo de áudio abaixo.", "Clear Audio Type": "Limpar o tipo de áudio", "Reduce noise": "Reduzir ruído",
  Clarity: "Clareza", "Reset loudness": "Redefinir o volume", Repair: "Reparar", "Audio type": "Tipo de áudio", "Duck under dialogue": "Baixar sob o diálogo", "Apply all presets": "Aplicar todas as predefinições", "Applies to all": "Vale para todos",
  "The +12 dB clip gain limit stopped short of the target.": "O limite de ganho de +12 dB do clipe parou antes do alvo.", Loudness: "Volume", "Tag the clip as Dialogue, Music, SFX or Ambience for one-click presets.": "Marque o clipe como Diálogo, Música, Efeito ou Ambiente para usar predefinições com um clique.",
  "Duck against Dialogue": "Baixar quando houver diálogo", "Loading looks": "Carregando visuais",

  // chroma key
  Blue: "Azul", "Click on the video preview to pick a color": "Clique na prévia do vídeo para escolher uma cor", Magenta: "Magenta", "Enable Green Screen": "Ativar tela verde", "Remove background color from video": "Remover a cor de fundo do vídeo",
  "Pick color from video": "Escolher cor do vídeo", "Spill Suppression": "Supressão de vazamento", "Key Color": "Cor da chave", "Reset to Defaults": "Voltar ao padrão", "Place video clips below this one to use as background": "Coloque clipes de vídeo abaixo deste para usar como fundo",
  Cyan: "Ciano", "Edge Softness": "Suavidade da borda", "Enable to remove background color": "Ative para remover a cor de fundo", "Green Screen": "Tela verde",

  // histórico
  History: "Histórico", "No snapshots saved": "Nenhuma cópia salva", "Snapshot name...": "Nome da cópia...", "Snapshot name": "Nome da cópia", "No actions yet": "Ainda não há ações", "Create Snapshot": "Criar cópia", "Snapshots (": "Cópias (",
  Luminance: "Luminância",

  // cor secundária
  "Secondary color wheel": "Roda de cor secundária", Secondary: "Secundária", "Reset to defaults": "Voltar ao padrão", "Centre Y": "Centro Y", "Limit to shape": "Limitar à forma", "Centre X": "Centro X", "Remove secondary": "Remover a secundária",
  Ellipse: "Elipse", "Add secondary": "Adicionar secundária", "Add a colour to the key": "Adicionar uma cor à chave", Denoise: "Reduzir ruído", Gray: "Cinza", "Pick, then +/- to widen or narrow the key. The matte view is preview only.": "Escolha e use +/- para ampliar ou reduzir a chave. A visão da máscara é só de prévia.",
  "Pick a colour from the Program monitor": "Escolha uma cor no monitor do programa", "Subtract a colour from the key": "Tirar uma cor da chave", "Invert shape": "Inverter a forma", "Invert matte": "Inverter a máscara", Min: "Mín.",
  "Correction (inside the matte)": "Correção (dentro da máscara)", Luma: "Luma", Key: "Chave", Soft: "Suave", "Key a colour range with the eyedropper, then correct only that range.": "Selecione uma faixa de cor com o conta-gotas e corrija só essa faixa.",
  "Push the matte towards a hue. Double-click to reset.": "Empurre a máscara para um matiz. Clique duas vezes para redefinir.",
  "Hue curves are part of the Premiere-order color pipeline. This clip still uses the classic order, so its current look is unchanged and the curves are off.": "As curvas de matiz fazem parte do processamento de cor na ordem do Premiere. Este clipe ainda usa a ordem clássica, então o visual atual não muda e as curvas ficam desligadas.",
  "Reset curve": "Redefinir a curva", "Hue curve type": "Tipo de curva de matiz", "Reset all hue curves": "Redefinir todas as curvas de matiz", "Click to add a point. Double-click or Delete removes it.": "Clique para adicionar um ponto. Clique duas vezes ou use Delete para remover.",
  Point: "Ponto", "Switch this clip to Premiere order": "Mudar este clipe para a ordem do Premiere", "Switch this clip to the Premiere-order pipeline": "Mudar este clipe para o processamento na ordem do Premiere",

  // quadros-chave
  "Select a property to animate": "Selecione uma propriedade para animar", "Animate property": "Animar propriedade", Volume: "Volume", "Animate Property": "Animar propriedade", "Scale Y": "Escala Y", "Scale X": "Escala X", "Keyframes (": "Quadros-chave (",
  "Position Y": "Posição Y", "Effect parameters only appear for effects on this clip. Add the effect first, then animate it here.": "Os parâmetros de efeito só aparecem para efeitos deste clipe. Adicione o efeito primeiro e depois anime aqui.",
  "Easing choices": "Opções de suavização", Pan: "Balanço", "No keyframes for this property. Add one to start animating.": "Esta propriedade não tem quadros-chave. Adicione um para começar a animar.", "Position X": "Posição X",
  "Keyframe value": "Valor do quadro-chave", "Clip time": "Tempo do clipe", "Delete keyframe": "Excluir quadro-chave",

  // visuais e LUTs
  "This clip only": "Só este clipe", "Camera input": "Entrada da câmera", "Input color space for this clip": "Espaço de cor de entrada deste clipe", "Use the footage setting": "Usar a configuração da gravação", "(Interpret Footage)": "(Interpretar gravação)",
  "None (as tagged)": "Nenhum (como marcado)", "Split every card into the clip as it is now (left) and with the change applied (right)": "Divide cada cartão entre o clipe como está agora (esquerda) e com a mudança aplicada (direita)",
  "Compare before and after": "Comparar antes e depois", "Before / after": "Antes / depois", Looks: "Visuais", "One-click color grades, shown on your footage": "Correções de cor com um clique, mostradas na sua gravação", "Effects not removed": "Efeitos não removidos",
  "Filter Applied": "Filtro aplicado", "Select a video or image clip to apply filters": "Selecione um clipe de vídeo ou imagem para aplicar filtros", "Look categories": "Categorias de visuais", "Filter not applied": "Filtro não aplicado", "Effects Cleared": "Efeitos removidos",
  "Filter intensity not changed": "Intensidade do filtro não alterada", "Remove All Effects": "Remover todos os efeitos", After: "Depois", LUTs: "LUTs", "LUT strength": "Intensidade da LUT",
  "Applied to the source before the whole grade (camera log to working space). The creative LUT stays separate.": "Aplicada à origem antes de toda a correção (log da câmera para o espaço de trabalho). A LUT criativa fica separada.",
  "Grade a clip, name the grade and save it. Saved looks appear here on your footage and apply to the selected clips.": "Corrija a cor de um clipe, dê um nome e salve. Os visuais salvos aparecem aqui sobre sua gravação e valem para os clipes selecionados.",
  "Unlock the clip's track and try again.": "Destrave a trilha do clipe e tente de novo.", "Look name": "Nome do visual", "Look applied": "Visual aplicado", "Look not saved": "Visual não salvo", "Import LUTs (.cube, .3dl)": "Importar LUTs (.cube, .3dl)",
  "LUT could not be removed": "Não foi possível remover a LUT", "Look saved": "Visual salvo", "Save grade as look": "Salvar a correção como visual", "Name this clip's grade": "Dê um nome à correção deste clipe", "Export the clip's input LUT as .cube": "Exportar a LUT de entrada do clipe como .cube",
  "Export the clip's LUT as .cube": "Exportar a LUT do clipe como .cube", "No LUTs yet. Import a .cube or .3dl file and it is kept here for every project, previewed on your footage.": "Ainda não há LUTs. Importe um arquivo .cube ou .3dl e ele fica aqui para todos os projetos, com prévia na sua gravação.",
  "Input LUT": "LUT de entrada", "Export creative LUT as .cube": "Exportar a LUT criativa como .cube", "Export input LUT as .cube": "Exportar a LUT de entrada como .cube", "Import LUTs to library": "Importar LUTs para a biblioteca",
  "Saved looks": "Visuais salvos", "Save this clip's whole grade as a look": "Salvar toda a correção deste clipe como visual", "Import LUT files": "Importar arquivos de LUT", "Previews show each LUT on top of this clip's current effects and grade.": "As prévias mostram cada LUT sobre os efeitos e a correção atuais deste clipe.",
  "White balance presets": "Predefinições de balanço de branco", "In a Rec.2020 / HDR project the LUT sees the picture in this space. Light above its range passes through instead of clipping.": "Em um projeto Rec.2020 / HDR, a LUT enxerga a imagem neste espaço. A luz acima da faixa passa direto em vez de ser cortada.",
  "PQ (ST 2084)": "PQ (ST 2084)", "Load Different LUT": "Carregar outra LUT", "LUT colour space (HDR projects)": "Espaço de cor da LUT (projetos HDR)", "Display (sRGB / Rec.709)": "Tela (sRGB / Rec.709)",

  // máscaras
  "Delete selected vertex": "Excluir o vértice selecionado", "Delete point": "Excluir ponto", "Draw a free-form Bezier mask on the Program monitor": "Desenhe uma máscara Bezier livre no monitor do programa", "Remove path keyframe at playhead": "Remover o quadro-chave do caminho na posição atual",
  "Path ·": "Caminho ·", "Pen tool: draw a mask on the Program monitor": "Caneta: desenhe uma máscara no monitor do programa", "Edit mask on Program monitor": "Editar a máscara no monitor do programa", "Masks control which parts of the clip are visible": "As máscaras controlam quais partes do clipe ficam visíveis",
  "Missing clip": "Clipe ausente", "X and Y are composition percentages. Adjust points for precise custom cutouts.": "X e Y são porcentagens da composição. Ajuste os pontos para recortes personalizados precisos.", "Matte source": "Origem da máscara", "The chosen clip’s": "O do clipe escolhido",
  "Matte channel": "Canal da máscara", "Masks (": "Máscaras (", "No masks on this clip": "Este clipe não tem máscaras", "Use another clip as a track matte": "Usar outro clipe como máscara de trilha", "Path points": "Pontos do caminho", "Track Matte": "Máscara de trilha",
  "Pick a clip…": "Escolha um clipe…", "Mask edit failed": "Falha ao editar a máscara", Masking: "Máscaras", Polygon: "Polígono", "Mask combine mode": "Modo de combinação das máscaras", "Add custom path mask": "Adicionar máscara de caminho personalizada",
  "Delete Mask": "Excluir máscara", "Control visible regions of clip": "Controle as regiões visíveis do clipe", "Add point": "Adicionar ponto", "Clear All": "Limpar tudo", "Click a shape above to add a mask": "Clique em uma forma acima para adicionar uma máscara",
  Channel: "Canal", "Combine with previous masks": "Combinar com as máscaras anteriores", Expansion: "Expansão", Feathering: "Suavização da borda", "Add Mask Shape": "Adicionar forma de máscara", "Duplicate Mask": "Duplicar máscara", "Add path point": "Adicionar ponto ao caminho",

  // combinar cor
  "Could not match color": "Não foi possível combinar a cor", "Apply match": "Aplicar a combinação", "Match Color": "Combinar cor", "Select a clip…": "Selecione um clipe…", "Pause playback and make sure both clips have a visible frame.": "Pause a reprodução e confira se os dois clipes têm um quadro visível.",
  "Reference clip": "Clipe de referência", "Applied. Before/After split is on in the Program monitor.": "Aplicado. A divisão antes/depois está ligada no monitor do programa.",
  "Match this clip to a reference clip. The reference frame is taken at the playhead when it is over that clip, otherwise from its middle.": "Combine este clipe com um clipe de referência. O quadro de referência é o da posição atual quando ela está sobre esse clipe; senão, o do meio dele.",
  "Match Color…": "Combinar cor…", "Before match": "Antes de combinar", "Toggle model list": "Alternar a lista de modelos", Model: "Modelo", "Favorite Models": "Modelos favoritos", "Analysis detail": "Detalhe da análise", "Morph Cut analysis detail": "Detalhe da análise do Morph Cut",

  // caminho de movimento
  "Motion Path": "Caminho de movimento", "Auto Orient": "Orientar automaticamente", "Path Points": "Pontos do caminho", "Tip:": "Dica:", "Click on the path to add points. Drag points to move them. Right-click to remove. Drag handles to adjust curves.": "Clique no caminho para adicionar pontos. Arraste os pontos para movê-los. Clique com o botão direito para remover. Arraste as alças para ajustar as curvas.",
  "Show Path": "Mostrar o caminho", "Motion paths animate the clip's position along a curved path over time. Use bezier handles for smooth curves.": "Os caminhos de movimento animam a posição do clipe ao longo de uma curva no tempo. Use as alças Bezier para curvas suaves.",
  "Editing:": "Editando:", "Clear path": "Limpar o caminho", "Path Type": "Tipo de caminho", "Motion preset duration": "Duração da predefinição de movimento", "Click to edit, double-click to reset": "Clique para editar, clique duas vezes para redefinir",
  "Edit Motion preset duration value": "Editar a duração da predefinição de movimento", "Motion preset duration value": "Valor da duração da predefinição de movimento", Out: "Saída", "Applied Animations": "Animações aplicadas", "Sets how long": "Define por quanto tempo",
  "Motion preset categories": "Categorias de predefinições de movimento", "Motion Preset Applied": "Predefinição de movimento aplicada", Transition: "Transição", "Preset Removed": "Predefinição removida", Emphasis: "Ênfase",

  // rastreamento de movimento
  "Measure local pixel motion": "Medir o movimento local dos pixels", "Motion Tracking": "Rastreamento de movimento", "Tracking algorithm": "Algoritmo de rastreamento", "(playhead).": "(posição atual).", "Advanced Options": "Opções avançadas", Tracked: "Rastreado",
  "Confidence Threshold": "Limite de confiança", "Pin to object": "Fixar ao objeto", "Feature Match": "Correspondência de características", "The region above is the target at frame": "A região acima é o alvo no quadro", "Re-track from here": "Rastrear de novo daqui",
  Correlation: "Correlação", "Source pixels ·": "Pixels de origem ·", Algorithm: "Algoritmo", "Whole clip": "Clipe inteiro", "Tracking in Progress ·": "Rastreamento em andamento ·", "Path Smoothing": "Suavização do caminho", "Tracking progress": "Andamento do rastreamento",
  Sticker: "Adesivo", "Y Offset": "Deslocamento Y", "X Offset": "Deslocamento X", "Re-track backward": "Rastrear de novo para trás", "Tracking range": "Faixa do rastreamento", "Optical Flow": "Fluxo óptico", Frame: "Quadro", "Tracking target": "Alvo do rastreamento",
  "Match textured patches between frames": "Combina trechos com textura entre os quadros", "Cancel Tracking": "Cancelar o rastreamento", "Set point": "Definir ponto", "Lost tracking on": "Rastreamento perdido em", "Follow motion": "Seguir o movimento",
  "Tracking alignment": "Alinhamento do rastreamento", "Point Y": "Ponto Y", "Remove Tracking": "Remover o rastreamento", "Point X": "Ponto X", "Tracking Failed": "O rastreamento falhou", "Follow a region and attach clips or graphics.": "Siga uma região e prenda clipes ou gráficos a ela.",
  "Apply to": "Aplicar a", "Tracking Complete ·": "Rastreamento concluído ·", "Forward ▸": "Para frente ▸", "Follow distinct visual corners": "Segue cantos visuais bem marcados", "Tracking quality by frame": "Qualidade do rastreamento por quadro", "Tracking quality": "Qualidade do rastreamento",

  // multicâmera
  "Add video clips to unlocked timeline tracks to use multi-camera editing": "Adicione clipes de vídeo a trilhas destravadas da linha do tempo para usar a edição multicâmera", "Automatic edit policy": "Regra da edição automática",
  "Add local MediaPipe face/reaction cues (slower)": "Adicionar pistas locais de rosto/reação do MediaPipe (mais lento)", "Delete camera group": "Excluir grupo de câmeras",
  "Choose recordings of the same event, create a group, then sync audio or cut between cameras at the playhead.": "Escolha gravações do mesmo evento, crie um grupo e depois sincronize o áudio ou alterne entre as câmeras na posição atual.", "Use wide shot": "Usar plano aberto",
  "Add local MediaPipe face/reaction cues": "Adicionar pistas locais de rosto/reação do MediaPipe", "Import manifest": "Importar manifesto", "Move the playhead inside the camera group": "Mova a posição atual para dentro do grupo de câmeras",
  "Add per-channel local Whisper transcripts": "Adicionar transcrições locais do Whisper por canal", "Participant priority": "Prioridade dos participantes", "Export OTIO": "Exportar OTIO", "Maximum shot length triggers a listener reaction or wide reset.": "O tamanho máximo do plano dispara uma reação de quem ouve ou volta ao plano aberto.",
  "Maximum shot": "Plano máximo", "Camera Groups": "Grupos de câmeras", "Minimum shot": "Plano mínimo", "Camera angle name": "Nome do ângulo da câmera", Energetic: "Enérgico", Conversation: "Conversa", "Automatic edit settings": "Configurações da edição automática",
  "Cut review": "Revisão dos cortes", "Export .orma": "Exportar .orma", "Energy winner": "Vencedor por energia", "Export manifest": "Exportar manifesto", "Camera group failed": "Falha no grupo de câmeras", "Manifest import failed": "Falha ao importar o manifesto",
  "Choose energy winner": "Escolher o vencedor por energia", "Audio sync failed": "Falha na sincronia do áudio", "Camera tools could not load": "Não foi possível carregar as ferramentas de câmera", "Auto Edit": "Edição automática", "Sustained overlap": "Sobreposição contínua",
  "Sync cameras before Auto Edit": "Sincronizar as câmeras antes da edição automática", "Create New Group": "Criar novo grupo", "Hold current camera": "Manter a câmera atual", "Sync cameras before Auto Edit (turn off to use manual offsets)": "Sincronizar as câmeras antes da edição automática (desligue para usar deslocamentos manuais)",
  "Analysis unavailable": "Análise indisponível", "Could not delete group": "Não foi possível excluir o grupo", "Find clips": "Buscar clipes", "Overlapping speakers": "Falantes sobrepostos", "Progressive PiP": "Imagem sobre imagem progressiva",
  "Social clip candidates added": "Candidatos a cortes para redes sociais adicionados", "Wide shot": "Plano aberto", "Automatic edits create an editable timeline track and undo in one step": "As edições automáticas criam uma trilha editável na linha do tempo e se desfazem em um passo", "Sync Audio": "Sincronizar áudio",
  "Camera audio synchronized": "Áudio das câmeras sincronizado", "Automatic multicam edit created": "Edição multicâmera automática criada", "The generated output track remains fully editable on the timeline.": "A trilha gerada continua totalmente editável na linha do tempo.",
  "Split active speakers": "Dividir os falantes ativos", "Could not remove angle": "Não foi possível remover o ângulo", "Multicam manifest imported": "Manifesto multicâmera importado", "Could not save offset": "Não foi possível salvar o deslocamento", "Could not rename angle": "Não foi possível renomear o ângulo",
  "Automatic edit failed": "A edição automática falhou", "Split layout": "Layout dividido", "Add per-channel local Whisper transcripts to the .orma artifact": "Adicionar transcrições locais do Whisper por canal ao arquivo .orma", Panel: "Painel", "Could not switch camera": "Não foi possível trocar a câmera",

  // vários clipes
  "Replace effects on selection": "Substituir os efeitos da seleção", "Clear effects from selection": "Limpar os efeitos da seleção", "Nudge clips down": "Mover os clipes para baixo",
  "Copy from the first selected visual layer, then apply the stack to all": "Copia da primeira camada visual selecionada e aplica o conjunto a todas", "Essential Sound": "Som essencial", "Batch Text": "Texto em lote", Nudge: "Deslocar",
  "Append effects to selection": "Acrescentar efeitos à seleção", "Selection Actions": "Ações da seleção", "Batch changes stay synchronized with the timeline": "As mudanças em lote ficam sincronizadas com a linha do tempo", "Copy first effect stack": "Copiar o primeiro conjunto de efeitos",
  "Delete selected clips": "Excluir os clipes selecionados", "Nudge clips up": "Mover os clipes para cima", "Selected clips rotation": "Rotação dos clipes selecionados", "Nudge clips left": "Mover os clipes para a esquerda", "Batch Effects": "Efeitos em lote",
  "Nudge clips right": "Mover os clipes para a direita", "Batch Transform": "Transformação em lote", "Align positions bottom": "Alinhar as posições embaixo", Align: "Alinhar", "Reset transforms": "Redefinir as transformações", "Align positions right": "Alinhar as posições à direita",
  "Compound Clip": "Clipe composto", Mixed: "Misto", "Align positions top": "Alinhar as posições no topo", "Align positions center": "Alinhar as posições ao centro", "Align positions middle": "Alinhar as posições no meio", "Align positions left": "Alinhar as posições à esquerda",

  // biblioteca de sons
  "All music genres": "Todos os gêneros musicais", "Sound unavailable": "Som indisponível", "Audio filters": "Filtros de áudio", "Could not add sound": "Não foi possível adicionar o som", "Sound library unavailable": "Biblioteca de sons indisponível",
  "Sound library": "Biblioteca de sons", "Loading sounds": "Carregando sons", "Filter by mood": "Filtrar por clima", "Clear filters": "Limpar filtros", "Choose another sound or reopen the audio browser.": "Escolha outro som ou reabra o navegador de áudio.",
  "Reload the editor to try again.": "Recarregue o editor para tentar de novo.", "All genres": "Todos os gêneros", "Sound library unavailable. Reload the editor to try again.": "Biblioteca de sons indisponível. Recarregue o editor para tentar de novo.", "Try previewing it again.": "Tente ouvir de novo.",
  "Try adjusting your filters.": "Tente ajustar os filtros.", "No sounds found": "Nenhum som encontrado", "Stop preview": "Parar a prévia", "Could not play sound": "Não foi possível tocar o som",

  // plugins nativos e clipes compostos
  "Rendering plugins…": "Processando os plugins…", "Missing:": "Ausente:", "Audio Units run in a separate helper process. A plugin that crashes or hangs is blocked and never takes the editor down.": "Os Audio Units rodam em um processo auxiliar separado. Um plugin que trava ou congela é bloqueado e nunca derruba o editor.",
  "Select 2+ clips to create a compound clip": "Selecione 2 ou mais clipes para criar um clipe composto", "Group clips into reusable compound clips": "Agrupe clipes em clipes compostos reutilizáveis", "Create Compound Clip": "Criar clipe composto",
  "Cancel rename": "Cancelar renomeação", "Create compound clips from selections": "Criar clipes compostos a partir das seleções", Flatten: "Achatar", "Duplicate current compound": "Duplicar o composto atual", "Nested Sequences": "Sequências aninhadas",
  "Compound edit failed": "A edição do composto falhou", "Compound Clips Library": "Biblioteca de clipes compostos", "Compound clip name": "Nome do clipe composto", "Confirm rename": "Confirmar renomeação",

  // redução de ruído
  "Noise reduction preset": "Predefinição de redução de ruído", "Apply Recommended Cleanup": "Aplicar a limpeza recomendada", "Cancel analysis": "Cancelar a análise", "Enable noise reduction": "Ativar a redução de ruído",
  "Detected noise best matches": "O ruído detectado se parece mais com", "Noise Reduction": "Redução de ruído", "Learned noise profile is active on this clip.": "O perfil de ruído aprendido está ativo neste clipe.", "Recommendation ready": "Recomendação pronta",
  "Auto-tuned with": "Ajustado automaticamente com", "Noise analysis progress": "Andamento da análise de ruído",
};
