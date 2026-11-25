/** Tradução do editor, parte D: inspetor (partículas, PiP, rastreamento planar, áudio, texto, vídeo, abas, modelos, transições, chave de cor, atalhos, quadros-chave, marcadores). */
export const MORE_D: Record<string, string> = {
  // redução de ruído (resto)
  "Reduce white noise, wind, hum, room tone, and background music while keeping speech or the wanted audio in front.": "Reduz ruído branco, vento, zumbido, som ambiente e música de fundo, mantendo a fala ou o áudio desejado em primeiro plano.",
  "Current mode:": "Modo atual:", "Preparing clip analysis": "Preparando a análise do clipe", "The audio source changed. Analyze this clip again.": "A origem do áudio mudou. Analise este clipe de novo.", "Hear Cleaned": "Ouvir limpo", "A/B Preview": "Prévia A/B",

  // partículas
  "Emission Rate": "Taxa de emissão", "Max Size": "Tamanho máximo", "Particle Settings": "Configurações das partículas", "No particle effects added": "Nenhum efeito de partículas adicionado", "Start Time (s)": "Tempo inicial (s)",
  "Particle effect preset": "Predefinição de efeito de partículas", Additive: "Aditivo", "Select a preset above to add effects": "Selecione uma predefinição acima para adicionar efeitos", "Remove color": "Remover cor", "Particle Count": "Quantidade de partículas",
  "Duration (s)": "Duração (s)", "Min Size": "Tamanho mínimo", Gravity: "Gravidade", "Select effect preset…": "Selecionar predefinição de efeito…", "Remove effect": "Remover efeito", Turbulence: "Turbulência", "Add color": "Adicionar cor",
  "Particle preset previews": "Prévias das predefinições de partículas", "Colors (": "Cores (",

  // imagem sobre imagem
  "Split Screen": "Tela dividida", "Uniform Scale": "Escala uniforme", "Y Scale": "Escala Y", "Top Left": "Canto superior esquerdo", "Border Radius": "Arredondamento da borda", "Picture-in-Picture": "Imagem sobre imagem",
  "Top Right": "Canto superior direito", "Drag clip in preview to fine-tune position": "Arraste o clipe na prévia para ajustar a posição", "Split Top": "Dividir em cima", "Bottom Right": "Canto inferior direito",
  "Position and scale video overlay": "Posicione e dimensione o vídeo sobreposto", "Split Right": "Dividir à direita", "Center & Full": "Centro e cheio", "Split Left": "Dividir à esquerda", "Bottom Left": "Canto inferior esquerdo",
  "Corner Positions": "Posições nos cantos", "Center Medium": "Centro médio", "X Scale": "Escala X", "Reset to Default": "Voltar ao padrão", "Split Bottom": "Dividir embaixo", "Center Small": "Centro pequeno", Appearance: "Aparência",

  // rastreamento planar
  "Top left": "Canto superior esquerdo", "Bottom right": "Canto inferior direito", "Cancel Planar Tracking": "Cancelar o rastreamento planar", "Top right": "Canto superior direito",
  "Keyframes Position, Scale and Rotation so the clip's frame covers the surface (a flat screen replacement without perspective).": "Cria quadros-chave de posição, escala e rotação para o quadro do clipe cobrir a superfície (troca de tela plana, sem perspectiva).",
  "Adds a four-point mask that follows the surface, so a grade, blur or key affects only that surface. Pick this clip to mask the footage itself.": "Adiciona uma máscara de quatro pontos que segue a superfície, para uma correção, desfoque ou chave afetar só ela. Escolha este clipe para mascarar a própria gravação.",
  "Set corners at this frame": "Definir os cantos neste quadro", "Bottom left": "Canto inferior esquerdo", Mask: "Máscara", "Apply track as": "Aplicar o rastreamento como", "No other clip to pin": "Não há outro clipe para fixar", "Apply track to": "Aplicar o rastreamento a",
  "Planar Tracking": "Rastreamento planar", "Lost the surface on": "Perdeu a superfície em", "Planar tracking range": "Faixa do rastreamento planar", "Corner pin target": "Alvo do ajuste de cantos", "Planar tracking progress": "Andamento do rastreamento planar",
  "Adds a Corner Pin effect to the clip, keyframed to the surface with full perspective. It maps the clip's frame, so a full-frame graphic fits best.": "Adiciona ao clipe um efeito de ajuste de cantos, com quadros-chave na superfície e perspectiva completa. Ele mapeia o quadro do clipe, então um gráfico em quadro cheio encaixa melhor.",
  "Track a flat surface by its four corners and pin a clip to it.": "Rastreie uma superfície plana pelos quatro cantos e fixe um clipe nela.", "Reset corners": "Redefinir os cantos", "Drag the corners on the Program monitor onto the surface at frame": "Arraste os cantos no monitor do programa até a superfície no quadro",

  // propriedades de áudio e texto
  "Loudness target": "Volume alvo", "Noise reduction": "Redução de ruído", "Custom loudness target value": "Valor do volume alvo personalizado", "Normalize loudness": "Normalizar o volume", Bypassed: "Ignorado", "Try the adjustment again.": "Tente o ajuste de novo.",
  "Only volume automation is currently supported.": "Por enquanto só há suporte para automação de volume.", "Ducking could not be applied": "Não foi possível aplicar a redução automática", "Music bed · duck mids": "Música de fundo · reduzir médios", "Custom loudness target": "Volume alvo personalizado",
  "Measures this clip's integrated loudness (ITU-R BS.1770-4) and sets its clip gain to land on the target. One undo step.": "Mede o volume integrado deste clipe (ITU-R BS.1770-4) e ajusta o ganho dele para chegar ao alvo. Um único desfazer.",
  "Custom…": "Personalizado…", Enhance: "Melhorar", "Voice clarity": "Clareza da voz", "Auto-duck under dialogue": "Baixar automaticamente sob o diálogo", "Equalizer preset": "Predefinição do equalizador",
  "Equalizer frequency response": "Resposta de frequência do equalizador", "Edit equalizer bands & effects": "Editar bandas do equalizador e efeitos", "Fade in": "Surgir", Flat: "Plano", "Fade out": "Desaparecer", "Audio adjustment failed": "Falha no ajuste de áudio",
  "Letter spacing": "Espaço entre letras", "Font unavailable": "Fonte indisponível", "Text content": "Conteúdo do texto", "Line height": "Altura da linha", "Letter spacing value": "Valor do espaço entre letras", "Line height value": "Valor da altura da linha",
  Style: "Estilo", "Background box": "Caixa de fundo", "Font family": "Família da fonte", Shadow: "Sombra", "Choose another font or import it in advanced text settings.": "Escolha outra fonte ou importe-a nas configurações avançadas de texto.", "Text alignment": "Alinhamento do texto",
  "Could not animate color": "Não foi possível animar a cor", "Could not adjust color": "Não foi possível ajustar a cor", "Opacity value": "Valor da opacidade", "Try the keyframe again.": "Tente o quadro-chave de novo.",
  "RAW Source": "Origem RAW", "Developed when it was imported (": "Revelado na importação (", "RAW Source Settings…": "Configurações da origem RAW…", "White balance": "Balanço de branco", Demosaic: "Demosaico", "K, tint": "K, matiz",
  "Reduce Reverb could not run": "Não foi possível reduzir o eco", "Remove Reduce Reverb": "Remover a redução de eco", "Reducing reverb…": "Reduzindo o eco…", "Reduce Reverb": "Reduzir o eco",
  "Spectrogram source": "Origem do espectrograma", "On this clip": "Neste clipe", "Hum shows as steady horizontal lines, clicks as vertical stripes, sibilance as bright bursts near the top.": "O zumbido aparece como linhas horizontais constantes, estalos como faixas verticais e chiados como lampejos brilhantes perto do topo.",
  "Analyze finds hum, clipping, clicks and sibilance in this clip and suggests settings. Applying is one undo step.": "A análise encontra zumbido, distorção, estalos e chiados neste clipe e sugere configurações. Aplicar é um único desfazer.", Spectrogram: "Espectrograma",
  "Style saved": "Estilo salvo", "No saved": "Nenhum salvo", "Style name": "Nome do estilo",

  // formas
  Fill: "Preenchimento", "Shader Fill": "Preenchimento com shader", "Offset Y": "Deslocamento Y", Shader: "Shader", Solid: "Sólido", "Offset X": "Deslocamento X", Corners: "Cantos", Dashed: "Tracejado", Stroke: "Contorno",
  "No shape clip selected": "Nenhum clipe de forma selecionado", "Shape clip": "Clipe de forma", "Fill Type": "Tipo de preenchimento", Dotted: "Pontilhado", "Source timecode of this clip's In and Out, from the file's embedded start timecode": "Timecode de origem da entrada e da saída deste clipe, a partir do timecode inicial gravado no arquivo",
  "This panel hit an error. Switch tabs and back to retry.": "Este painel deu erro. Troque de aba e volte para tentar de novo.",

  // rampa de velocidade
  "Click to add • Drag to move • Click a point to remove": "Clique para adicionar • Arraste para mover • Clique em um ponto para remover", "Add Freeze Frame at Playhead": "Adicionar imagem congelada na posição atual", "Playback Speed": "Velocidade de reprodução",
  "Pitch Correct": "Corrigir o tom", "Reset Speed & Effects": "Redefinir velocidade e efeitos", "Remove freeze frame": "Remover a imagem congelada", Reverse: "Inverter", "Speed Curve Presets": "Predefinições de curva de velocidade",
  "Remove speed keyframe": "Remover o quadro-chave de velocidade", "Effective duration:": "Duração efetiva:", "High (slower)": "Alta (mais lento)", "No media clip selected": "Nenhum clipe de mídia selecionado", "Speed:": "Velocidade:", "Range:": "Faixa:",
  "Low (faster)": "Baixa (mais rápido)", "Current Settings": "Configurações atuais", "Speed edit failed": "Falha ao editar a velocidade", "Time Interpolation": "Interpolação de tempo", Medium: "Média", "Custom Speed": "Velocidade personalizada",
  "Re-stabilize": "Estabilizar de novo", "Stabilization failed:": "A estabilização falhou:", "First use requires a one-time download (~65 MB)": "O primeiro uso exige um download único (~65 MB)", Strength: "Intensidade",

  // adesivos
  "Failed to import custom sticker": "Falha ao importar o adesivo personalizado", "No emojis found": "Nenhum emoji encontrado", "Choose custom sticker image": "Escolher a imagem do adesivo personalizado", Emojis: "Emojis", "All stickers": "Todos os adesivos",
  "Emoji categories": "Categorias de emojis", "Sticker categories": "Categorias de adesivos",

  // inspetor de legendas
  "Outline Color": "Cor do contorno", "Font Size": "Tamanho da fonte", "Outline & Shadow": "Contorno e sombra", "Enter subtitle text...": "Digite o texto da legenda...", "No word-level timing data. Re-generate captions to enable animation.": "Não há tempo por palavra. Gere as legendas de novo para ativar a animação.",
  "Animation style": "Estilo da animação", "Saved Styles": "Estilos salvos", "Shadow X": "Sombra X", "Custom font uploaded": "Fonte personalizada enviada", "Select subtitle text color": "Selecionar a cor do texto da legenda", "Outline Width": "Espessura do contorno",
  "Position %": "Posição %", "Shadow Color": "Cor da sombra", "Select caption shadow color": "Selecionar a cor da sombra da legenda", Lines: "Linhas", "Background opacity": "Opacidade do fundo", "Select highlight color": "Selecionar a cor do destaque",
  "Text Color": "Cor do texto", "Shadow Blur": "Desfoque da sombra", Colors: "Cores", "Safe Margin percent": "Porcentagem da margem segura", "WebVTT Cue Settings": "Configurações de trecho WebVTT", "Select subtitle background color": "Selecionar a cor de fundo da legenda",
  "Line unit": "Unidade da linha", Percent: "Porcentagem", "Font Family": "Família da fonte", "Text Content": "Conteúdo do texto", "Cue line unit": "Unidade da linha do trecho", "Box & Safe Area": "Caixa e área segura",
  "Overrides the position above and is written to WebVTT export. SRT cannot store cue settings.": "Substitui a posição acima e é gravado na exportação WebVTT. O SRT não guarda configurações de trecho.", "End Time": "Tempo final", "Subtitle position": "Posição da legenda",
  "Cue position": "Posição do trecho", "Box Padding Y": "Margem interna Y da caixa", "Safe Margin %": "Margem segura %", "Cue align": "Alinhamento do trecho", "Cue line": "Linha do trecho", "Highlight Color": "Cor do destaque", "Box Padding X": "Margem interna X da caixa",
  "Upload Custom Font": "Enviar fonte personalizada", "Size %": "Tamanho %", "Subtitle font file": "Arquivo da fonte da legenda", "Select caption outline color": "Selecionar a cor do contorno da legenda", "Font upload failed": "Falha ao enviar a fonte",
  "Clear cue settings": "Limpar configurações do trecho", "Keeps the caption this far from every edge (title-safe is 5 to 10 percent).": "Mantém a legenda a esta distância de cada borda (a área segura para títulos é de 5 a 10 por cento).", "Cue size": "Tamanho do trecho",
  "Remove outline and shadow": "Remover contorno e sombra", "Delete Subtitle": "Excluir legenda", "Shadow Y": "Sombra Y", "Corner Radius": "Raio dos cantos", "No SVG clip selected": "Nenhum clipe SVG selecionado", "Select color": "Selecionar cor", "SVG color mode": "Modo de cor do SVG", Mode: "Modo",

  // abas do inspetor
  "Local Auto-Captions": "Legendas automáticas locais", "Editable Captions": "Legendas editáveis", "Remove Background": "Remover fundo", "Find hard cuts in this clip, then split it or add markers.": "Encontre cortes secos neste clipe e depois divida ou adicione marcadores.",
  "Scene Edit Detection": "Detecção de cortes de cena", "Auto Reframe": "Reenquadramento automático", "Quick Actions": "Ações rápidas", "Import SRT / VTT as Text": "Importar SRT / VTT como texto", "Import SRT or VTT file": "Importar arquivo SRT ou VTT",
  "Detect Scene Edits": "Detectar cortes de cena", "Detect Scene Edits…": "Detectar cortes de cena…", "Local Highlights": "Destaques locais", "Motion Presets": "Predefinições de movimento", "Roll / Crawl": "Rolagem / Letreiro", "Emphasis Animation": "Animação de ênfase",
  Keyframes: "Quadros-chave", "Text Animation": "Animação de texto", "Audio repair": "Reparo de áudio", "Beat Sync": "Sincronia com batidas", "Auto Cut Silence": "Cortar silêncio automaticamente", "Advanced audio tools": "Ferramentas avançadas de áudio",
  "Loading Reduce Reverb…": "Carregando a redução de eco…", "Audio Effects": "Efeitos de áudio", "Surround pan": "Balanço surround", "Audio plugins": "Plugins de áudio", "Voice Over": "Narração", "Spectral editing": "Edição espectral",
  "Loading spectral editor…": "Carregando o editor espectral…", "Loading audio plugins…": "Carregando os plugins de áudio…", "Color Grading": "Correção de cor", "Comparison View": "Visão de comparação", "Could not remove recipe": "Não foi possível remover a receita",
  "Text Behind Subject": "Texto atrás do assunto", "Chroma Key (Green Screen)": "Chave de cor (tela verde)", "Background Removal": "Remoção de fundo", "Particle Effects": "Efeitos de partículas", Enable: "Ativar", Update: "Atualizar",
  "The recipe could not be removed from this clip.": "A receita não pôde ser removida deste clipe.", "Remove recipe": "Remover receita", "Video Effects": "Efeitos de vídeo", "Particle edit failed": "Falha ao editar as partículas",
  "Speed Curves": "Curvas de velocidade", Stabilization: "Estabilização", "Speed & Direction": "Velocidade e direção", "Shape Properties": "Propriedades da forma", "Advanced text properties": "Propriedades avançadas do texto", "SVG Properties": "Propriedades do SVG",
  "Nudge down 1 pixel": "Mover 1 pixel para baixo", "3D Transforms": "Transformações 3D", "Anchor Point": "Ponto de ancoragem", "Fit Mode": "Modo de encaixe", "Nudge left 1 pixel": "Mover 1 pixel para a esquerda", Alignment: "Alinhamento",
  "Nudge position by one pixel": "Mover a posição em 1 pixel", "Advanced rotation": "Rotação avançada", "Increase rotation": "Aumentar a rotação", "Decrease rotation": "Diminuir a rotação", Crop: "Cortar", "Advanced blending": "Mistura avançada",
  "Nudge up 1 pixel": "Mover 1 pixel para cima", "Nudge right 1 pixel": "Mover 1 pixel para a direita",

  // modelos
  "Configure template variables": "Configurar as variáveis do modelo", "Start with a pre-made project": "Comece com um projeto pronto", "No templates in this category": "Não há modelos nesta categoria", "Back to Templates": "Voltar aos modelos",
  "Save Current Project as Template": "Salvar o projeto atual como modelo", Cloud: "Nuvem", "Use This Template": "Usar este modelo", "Built-in": "Incluído", "Previous fields": "Campos anteriores", "Import media to use here": "Importe mídia para usar aqui",
  "Reset to default": "Voltar ao padrão", "Fill in required fields:": "Preencha os campos obrigatórios:", "Apply Template": "Aplicar modelo", "This template has no editable variables": "Este modelo não tem variáveis editáveis",
  "Select a template to edit variables": "Selecione um modelo para editar as variáveis", "Template Variables": "Variáveis do modelo", "No media available": "Nenhuma mídia disponível", "Next fields": "Próximos campos",

  // animação de texto
  "Advanced animation controls": "Controles avançados de animação", "Text animation previews": "Prévias da animação de texto", "No text clip selected": "Nenhum clipe de texto selecionado", "Animation Preset": "Predefinição de animação",
  "Slide Settings": "Configurações do deslize", "Wave Settings": "Configurações da onda", "Text animation phase": "Fase da animação de texto", "Animation will play during preview and export. Total animation time:": "A animação roda na prévia e na exportação. Tempo total da animação:",
  "Shake Settings": "Configurações da tremida", Angle: "Ângulo", Overshoot: "Ultrapassagem", "Out Duration": "Duração da saída", Distance: "Distância", Frequency: "Frequência", "Bounce Settings": "Configurações do quique",
  "Rotate Settings": "Configurações da rotação", "Glitch Settings": "Configurações do glitch", "Scale To": "Escalar para", Entry: "Entrada", Amplitude: "Amplitude", "Fade Settings": "Configurações do esmaecimento", "Start Opacity": "Opacidade inicial",
  "Pop Settings": "Configurações do estouro", Bounces: "Quiques", Exit: "Saída", "End Opacity": "Opacidade final", "Scale Settings": "Configurações da escala", "Scale From": "Escalar de", "In Duration": "Duração da entrada",
  Down: "Para baixo", "End off-screen": "Terminar fora da tela", "Up (credits)": "Para cima (créditos)", "Moves across the whole clip duration. Not applied to 3D titles.": "Se move durante toda a duração do clipe. Não vale para títulos 3D.", "Scroll mode": "Modo de rolagem",
  Right: "Direita", "Start off-screen": "Começar fora da tela", Direction: "Direção", "Left (ticker)": "Esquerda (letreiro)", "Scroll direction": "Direção da rolagem",

  // texto
  Roughness: "Rugosidade", "Custom Font": "Fonte personalizada", Underline: "Sublinhado", Italic: "Itálico", "Custom Uploads": "Envios personalizados", "Center Both": "Centralizar nos dois", Center: "Centro", "Position on Canvas": "Posição na tela",
  Metalness: "Metalicidade", Left: "Esquerda", "Align to Canvas": "Alinhar à tela", "Bevel Thickness": "Espessura do chanfro", "Enter text...": "Digite o texto...", Material: "Material", Depth: "Profundidade",
  "The uploaded font could not be loaded.": "A fonte enviada não pôde ser carregada.", Progress: "Progresso", "Letter Spacing": "Espaço entre letras", "3D Text": "Texto 3D", "Text Material": "Material do texto", "Text material previews": "Prévias do material do texto",
  "Line Height": "Altura da linha", "Bevel Segments": "Segmentos do chanfro", "Applying the full Text inspector to": "Aplicando o inspetor de texto completo a", "Bevel Size": "Tamanho do chanfro", "Text Align": "Alinhamento do texto",
  "Unsaved audio — save to media, add to timeline, or download to keep it.": "Áudio não salvo: salve na mídia, adicione à linha do tempo ou baixe para guardar.", "Open Settings": "Abrir configurações",
  "Rotation X": "Rotação X", "Preserve 3D": "Preservar 3D", "Tip: 3D rotations allow you to rotate layers along X, Y, and Z axes for depth effects. Adjust perspective to control the 3D depth perception.": "Dica: as rotações 3D permitem girar camadas nos eixos X, Y e Z para criar profundidade. Ajuste a perspectiva para controlar a percepção de profundidade 3D.",
  "Transform Style": "Estilo da transformação", "Rotation Z": "Rotação Z", "Rotation Y": "Rotação Y", Perspective: "Perspectiva",

  // inspetor de transição
  "Maximum Pixel Size": "Tamanho máximo do pixel", Slices: "Fatias", "Transition Applied": "Transição aplicada", "Transition alignment": "Alinhamento da transição", Randomness: "Aleatoriedade", "Keep the preset for every project in this app": "Manter a predefinição para todos os projetos neste aplicativo",
  "Maximum Offset": "Deslocamento máximo", "Keep the preset in this project": "Manter a predefinição neste projeto", Slats: "Ripas", End: "Fim", "Transition easing": "Suavização da transição", "Save to library": "Salvar na biblioteca",
  "Place two video clips next to each other on an unlocked track.": "Coloque dois clipes de vídeo lado a lado em uma trilha destravada.", Clockwise: "Sentido horário", "Ease in": "Entrada suave", "Ease in-out": "Entrada e saída suaves", "Ease out": "Saída suave",
  "Burn Intensity": "Intensidade da queima", "Transition preset": "Predefinição de transição", Bands: "Faixas", "Transition Failed": "A transição falhou", "Apply transition": "Aplicar transição", Corner: "Canto", "Transition Removed": "Transição removida",
  "Blur Strength": "Intensidade do desfoque", "New pattern": "Novo padrão", "No adjacent video cuts": "Não há cortes de vídeo vizinhos", "Save as preset…": "Salvar como predefinição…", "Custom image": "Imagem personalizada", Rotations: "Rotações",
  "Quadratic in-out": "Quadrática de entrada e saída", "Could not apply all transitions": "Não foi possível aplicar todas as transições", "Flash Intensity": "Intensidade do flash", Gradient: "Degradê", "Gradient image": "Imagem do degradê",
  "Center Y": "Centro Y", "Center X": "Centro X", "Push Out": "Empurrar para fora", "Border width": "Espessura da borda", "Start Angle": "Ângulo inicial", "Start / end": "Início / fim", "Border colour": "Cor da borda", Softness: "Suavidade",
  "Replace transition": "Substituir transição", Seed: "Semente", "Fold Shadow": "Sombra da dobra", "Fold shadow": "Sombra da dobra", Waves: "Ondas", Warmth: "Calor", "Tile Columns": "Colunas de ladrilhos",

  // Ultra Key
  "Pick the key color from the Program monitor (Esc cancels)": "Escolha a cor da chave no monitor do programa (Esc cancela)", "Pick key color from the Program monitor": "Escolher a cor da chave no monitor do programa", Composite: "Composição",
  "Spill suppression": "Supressão de vazamento", "Reset Ultra Key": "Redefinir o Ultra Key", Default: "Padrão", "Key color": "Cor da chave", "Click the screen colour on the Program monitor. Esc cancels.": "Clique na cor da tela no monitor do programa. Esc cancela.",
  Relaxed: "Relaxado", Setting: "Configuração", "Matte cleanup": "Limpeza da máscara", "Matte generation": "Geração da máscara", Alpha: "Alfa",

  // efeitos de vídeo
  "Unknown shader": "Shader desconhecido", "No effects match “": "Nenhum efeito corresponde a “", "Effect could not be applied": "Não foi possível aplicar o efeito", "No effects applied": "Nenhum efeito aplicado", "Copy effect stack": "Copiar o conjunto de efeitos",
  Value: "Valor", "Edit this secondary in the Color tab, HSL Secondary.": "Edite esta secundária na aba Cor, em HSL secundária.", "Effects ·": "Efeitos ·", "Effect picker categories": "Categorias do seletor de efeitos", "The effect could not be saved on this clip.": "O efeito não pôde ser salvo neste clipe.",
  "Paste and replace effects": "Colar e substituir efeitos", "Visual effect stack": "Conjunto de efeitos visuais", "Clear effect stack": "Limpar o conjunto de efeitos", "Paste effect stack": "Colar o conjunto de efeitos", "The shader could not be saved on this clip.": "O shader não pôde ser salvo neste clipe.",
  "Duplicate effect": "Duplicar efeito", "Add video effect": "Adicionar efeito de vídeo", "Drag to reorder effect": "Arraste para reordenar o efeito", "Select an unlocked compatible layer and try again.": "Selecione uma camada compatível e destravada e tente de novo.",
  "Add Effect": "Adicionar efeito", "Saved with v": "Salvo com a v", "Shader effect previews": "Prévias dos efeitos de shader", "Search visual effects": "Buscar efeitos visuais", "Shaders ·": "Shaders ·",

  // vozes e narração
  Cloned: "Clonada", "Search voices": "Buscar vozes", "Unlock session to browse voices": "Destrave a sessão para ver as vozes", Favorites: "Favoritas", "Search by name, accent, gender...": "Buscar por nome, sotaque, gênero...",
  "Open microphone settings": "Abrir as configurações do microfone", "Stop & Add to Timeline": "Parar e adicionar à linha do tempo", "Cancel (Esc)": "Cancelar (Esc)", "New Voice Over track": "Nova trilha de narração", "Cancel recording": "Cancelar a gravação",
  "Your saved microphone is not connected. The system default will be used.": "O microfone salvo não está conectado. Será usado o padrão do sistema.", Takes: "Tomadas", "Takes ·": "Tomadas ·", "Fill sequence with this view": "Preencher a sequência com esta visão",

  // painel do inspetor
  "Could not read the selected subtitle file.": "Não foi possível ler o arquivo de legenda selecionado.", "Recipe unavailable": "Receita indisponível", "Captions imported with warnings": "Legendas importadas com avisos", "Failed to enhance audio:": "Falha ao melhorar o áudio:",
  "Could not update recipe": "Não foi possível atualizar a receita", "The recipe controls could not be saved for this clip.": "Os controles da receita não puderam ser salvos neste clipe.", "Recipe updated": "Receita atualizada",
  "This recipe definition is no longer available.": "A definição desta receita não está mais disponível.", "Inspector sections": "Seções do inspetor", "Each cue is now an editable text clip on the Captions track.": "Cada trecho agora é um clipe de texto editável na trilha de legendas.",
  "Captions imported": "Legendas importadas", "Loading camera tools…": "Carregando as ferramentas de câmera…", "Noise cleanup applied": "Limpeza de ruído aplicada", "Fine-tune or switch presets in Background Noise Removal.": "Ajuste ou troque as predefinições em Remoção de ruído de fundo.",
  "Caption import failed": "Falha ao importar as legendas",

  // troca de arquivos entre programas
  "OpenTimelineIO. Nested sequences stay nested (stacks).": "OpenTimelineIO. As sequências aninhadas continuam aninhadas (pilhas).", "Include markers": "Incluir marcadores", "Names, comments and range lengths where the format has a place for them.": "Nomes, comentários e durações de trechos onde o formato tem lugar para eles.",
  "AAF:": "AAF:", "Pick any sequence, open or not, and a format.": "Escolha qualquer sequência, aberta ou não, e um formato.", "CMX3600, one file per video track. Nests are flattened and reported.": "CMX3600, um arquivo por trilha de vídeo. As aninhadas são achatadas e informadas.",
  "It carries clips, speed, dissolves, levels and markers, but not effects, nested sequences or embedded media.": "Leva clipes, velocidade, dissoluções, níveis e marcadores, mas não efeitos, sequências aninhadas nem mídia embutida.",
  "Export report": "Relatório de exportação", "Could not copy the report": "Não foi possível copiar o relatório", "Report copied": "Relatório copiado", "The file was saved. These parts of the project could not be carried into this format.": "O arquivo foi salvo. Estas partes do projeto não puderam ser levadas para este formato.", "Copy report": "Copiar relatório",

  // atalhos do teclado
  "Search shortcuts...": "Buscar atalhos...", "Find shortcuts, choose a preset, or customize your keys.": "Encontre atalhos, escolha uma predefinição ou personalize suas teclas.", "Search shortcuts": "Buscar atalhos", "Keyboard shortcut presets": "Predefinições de atalhos do teclado",
  "No shortcuts found": "Nenhum atalho encontrado", "Keyboard Shortcuts": "Atalhos do teclado", "Keyboard shortcut preset": "Predefinição de atalhos do teclado", "Click a shortcut key to customize • Press": "Clique em um atalho para personalizar • Pressione",
  "Shortcut category": "Categoria do atalho", "Press keys...": "Pressione as teclas...",

  // editor de quadros-chave
  "Select a clip with keyframes to edit": "Selecione um clipe com quadros-chave para editar", "Ease in/out": "Entrada/saída suaves", "Keyframe value graph": "Gráfico dos valores dos quadros-chave", "Interpolation side": "Lado da interpolação", "Ease presets": "Predefinições de suavização",
  Interpolation: "Interpolação", "Keyframe interpolation": "Interpolação dos quadros-chave", "Close keyframe editor": "Fechar o editor de quadros-chave", "Spatial Interpolation (position path)": "Interpolação espacial (caminho da posição)",
  "Paste copied keys into the property shown in the graph": "Cola os quadros-chave copiados na propriedade mostrada no gráfico", "Temporal Interpolation (": "Interpolação temporal (", "Paste into active property": "Colar na propriedade ativa", "Overlay properties": "Sobrepor propriedades",
  "Which side of each selected keyframe an interpolation type applies to": "Em qual lado de cada quadro-chave selecionado vale o tipo de interpolação", "Paste at the playhead": "Colar na posição atual", "Previous keyframe page": "Página anterior de quadros-chave",
  "Speed graph: rate of change per second. Select a keyframe, then drag its square handles: sideways sets the influence, up and down the speed. Each curve is scaled to its own peak.": "Gráfico de velocidade: taxa de variação por segundo. Selecione um quadro-chave e arraste as alças quadradas: para os lados ajusta a influência, para cima e para baixo a velocidade. Cada curva é escalada pelo próprio pico.",
  Hold: "Manter", "No keyframes": "Sem quadros-chave", Property: "Propriedade", "Next keyframe page": "Próxima página de quadros-chave",

  // marcadores
  "No markers match the filters.": "Nenhum marcador corresponde aos filtros.", "Enter the in point as HH:MM:SS:FF or seconds.": "Digite o ponto de entrada como HH:MM:SS:FF ou em segundos.", "Enter the duration as HH:MM:SS:FF or seconds.": "Digite a duração como HH:MM:SS:FF ou em segundos.",
  Name: "Nome", "Marker type": "Tipo de marcador", "Marker comment": "Comentário do marcador", "Marker list": "Lista de marcadores", "Marker in point": "Ponto de entrada do marcador", Colour: "Cor", "Marker duration": "Duração do marcador", "Marker colour": "Cor do marcador",
};
