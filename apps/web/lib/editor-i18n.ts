/**
 * Tradução do editor (OpenReel) para português. O OpenReel não tem idiomas (os textos estão fixos no código dele) e queremos
 * mantê-lo como dependência isolada, não como um fork. Então a página do ALXclips troca os textos que aparecem no iframe,
 * que é da mesma origem (veja editor-translate.ts). Texto que não está aqui continua em inglês; para traduzir mais, é só
 * acrescentar a linha. Chaves: o texto exato do editor (trecho por trecho, sem espaços sobrando).
 */
import { EFFECT_KINDS, EXTRA } from "./editor-i18n-extra";
import { MORE_A } from "./editor-i18n-more-a";
import { MORE_B } from "./editor-i18n-more-b";
import { MORE_C } from "./editor-i18n-more-c";
import { MORE_D } from "./editor-i18n-more-d";
import { MORE_E } from "./editor-i18n-more-e";
import { MORE_F } from "./editor-i18n-more-f";
import { MORE_G } from "./editor-i18n-more-g";
import { MORE_H } from "./editor-i18n-more-h";
import { TEMPLATES } from "./editor-i18n-templates";

const BASE: Record<string, string> = {
  // barra de menus
  File: "Arquivo", Edit: "Editar", Clip: "Clipe", Sequence: "Sequência", Effects: "Efeitos", View: "Exibir", Window: "Janela", Help: "Ajuda",
  Saved: "Salvo", "Saving…": "Salvando…", Idle: "Em espera", "Sequence 1": "Sequência 1",
  // NÃO traduzir "Render", "Export", "Collaborate", "Backup" nem "AI assist" sozinhos: a ponte (patches/openreel-bridge.patch)
  // esconde esses botões pelo texto em inglês, e traduzir faria eles reaparecerem.

  // menu Arquivo
  "New project…": "Novo projeto…", "Open project…": "Abrir projeto…", "Import media…": "Importar mídia…",
  "Record screen or camera…": "Gravar tela ou câmera…", "Save project…": "Salvar projeto…", "Save project as…": "Salvar projeto como…",
  "Save version…": "Salvar versão…", "Export…": "Exportar…", "Quick export": "Exportação rápida", "Collaborate…": "Colaborar…",
  "Compress video…": "Comprimir vídeo…", "Import captions…": "Importar legendas…", "Embed CEA-608 captions…": "Embutir legendas CEA-608…",
  "Export timeline": "Exportar linha do tempo", "Import timeline": "Importar linha do tempo", "Settings & API keys…": "Configurações e chaves de API…",
  "Back to home": "Voltar ao início",

  // menu Editar
  Undo: "Desfazer", Redo: "Refazer", Cut: "Recortar", Copy: "Copiar", Paste: "Colar", Duplicate: "Duplicar", Delete: "Excluir",
  "Select all": "Selecionar tudo", "Find a tool or effect…": "Buscar ferramenta ou efeito…",

  // menu Clipe
  "Split at playhead": "Dividir na posição atual", "Trim start to playhead": "Cortar o início até a posição atual",
  "Trim end to playhead": "Cortar o fim a partir da posição atual", "Ripple delete": "Excluir e fechar o espaço",
  "Insert selected media": "Inserir a mídia selecionada", "Overwrite with selected media": "Sobrescrever com a mídia selecionada",
  "Replace clip from Source monitor": "Substituir o clipe pelo do monitor de origem", "Fit to Fill from Source monitor": "Ajustar para preencher (monitor de origem)",
  "Lift In/Out range": "Retirar o trecho entrada/saída", "Extract In/Out range": "Extrair o trecho entrada/saída",
  "Add edit to all tracks": "Adicionar corte em todas as trilhas", "Add edit to targeted tracks": "Adicionar corte nas trilhas alvo",
  "Apply default transition": "Aplicar a transição padrão", "Paste insert": "Colar inserindo", "Toggle track target": "Alternar trilha alvo",
  "Toggle sync lock": "Alternar travamento de sincronia", "Extend edit to playhead": "Estender o corte até a posição atual",
  "Extend video edit to playhead": "Estender o corte de vídeo até a posição atual", "Extend audio edit to playhead": "Estender o corte de áudio até a posição atual",
  "J-cut (audio leads)": "Corte em J (áudio entra antes)", "L-cut (audio trails)": "Corte em L (áudio continua depois)",
  "Match frame": "Quadro correspondente", "Reverse match frame": "Quadro correspondente (inverso)", "Audio channels…": "Canais de áudio…",
  "Audio: Enhance Speech": "Áudio: melhorar a fala", "Audio: Reduce Reverb": "Áudio: reduzir o eco", "Speed/Duration…": "Velocidade e duração…",
  "Replace with linked composition": "Substituir pela composição vinculada", "Open linked composition": "Abrir composição vinculada",
  "Render and replace": "Renderizar e substituir", "Restore unrendered": "Restaurar sem renderizar", "Reset clip transform": "Redefinir a transformação do clipe",
  "Add text": "Adicionar texto", "Keyframe editor": "Editor de quadros-chave",

  // menu Sequência
  "Project settings": "Configurações do projeto", "Create multi-camera source…": "Criar origem multicâmera…", "Multi-camera monitor": "Monitor multicâmera",
  "Flatten multi-camera": "Achatar multicâmera", "Multi-camera editing…": "Edição multicâmera…", "Add video track": "Adicionar trilha de vídeo",
  "Add audio track": "Adicionar trilha de áudio", "Fit timeline": "Ajustar a linha do tempo", "Toggle snapping": "Alternar encaixe",
  "Render Effects In to Out": "Renderizar efeitos de entrada a saída", "Render In to Out": "Renderizar de entrada a saída",
  "Delete render files": "Excluir arquivos de renderização", "Loop playback": "Repetir a reprodução",

  // menu Efeitos / Exibir / Janela / Ajuda
  "Video effects": "Efeitos de vídeo", Transitions: "Transições", "Audio mixer": "Mixer de áudio", Recipes: "Receitas", Markers: "Marcadores",
  "Media Browser": "Navegador de mídia", Metadata: "Metadados", "Review comments": "Comentários de revisão", "Version history": "Histórico de versões",
  "Project templates": "Modelos de projeto", "Manage plugins…": "Gerenciar plugins…",
  "Action history": "Histórico de ações", "Project JSON / comments": "JSON do projeto / comentários",
  "Maximize timeline": "Maximizar a linha do tempo", "Keyboard shortcuts": "Atalhos do teclado",
  Workspaces: "Áreas de trabalho", "Save as new workspace…": "Salvar como nova área de trabalho…", "Reset workspace": "Redefinir a área de trabalho",
  "Update saved workspace": "Atualizar a área de trabalho salva", "Editor tour": "Tour do editor", "Animation & effects tour": "Tour de animação e efeitos",
  Documentation: "Documentação", "Report an issue": "Informar um problema", "About OpenReel": "Sobre o ALXclips", OpenReel: "ALXclips",

  // painel do projeto
  Project: "Projeto", Stock: "Banco de mídia", Recordings: "Gravações", Import: "Importar", All: "Tudo", Video: "Vídeo", Audio: "Áudio", Images: "Imagens",
  Sequences: "Sequências", Missing: "Ausentes", Relink: "Reconectar", offline: "indisponível", "Media offline": "Mídia indisponível",
  "Add media": "Adicionar mídia", "Sort: Recent ▾": "Ordenar: recentes ▾", "Search media": "Buscar mídia", "Import media": "Importar mídia",
  "Media sources": "Fontes de mídia", Record: "Gravar", "New bin": "Nova pasta", "New bin from selection": "Nova pasta com a seleção",
  "Smart bins: saved searches that update live": "Pastas inteligentes: buscas salvas que se atualizam sozinhas", "Grid view": "Exibir em grade",
  "List view": "Exibir em lista", "Sort media": "Ordenar mídia", "New sequence": "Nova sequência", "Show Only Missing Assets": "Mostrar só os arquivos ausentes",
  "Relink from Folder": "Reconectar a partir de uma pasta", "Search in: All columns": "Buscar em: todas as colunas",

  // monitor e reprodução
  Program: "Programa", Source: "Origem", "Timeline 1": "Linha do tempo 1", Fit: "Ajustar", "Preview unavailable": "Prévia indisponível", Retry: "Tentar de novo",
  "Retry preview": "Tentar a prévia de novo", "Preview Zoom": "Zoom da prévia", "Playback quality": "Qualidade da reprodução", "Preview options": "Opções da prévia",
  "Enter a timecode or seconds. Up and Down move one frame; Shift moves ten frames.": "Digite um tempo (timecode) ou segundos. Cima e Baixo andam um quadro; com Shift, dez quadros.",
  "Mark in": "Marcar entrada", "Mark out": "Marcar saída", "Go to start": "Ir ao início", "Go to end": "Ir ao fim", "Previous frame": "Quadro anterior",
  "Next frame": "Próximo quadro", Play: "Reproduzir", Mute: "Silenciar", "Full Screen": "Tela cheia", "Mark In at playhead (I)": "Marcar entrada na posição atual (I)",
  "Mark Out at playhead (O)": "Marcar saída na posição atual (O)", "Go to start (Home)": "Ir ao início (Home)", "Go to end (End)": "Ir ao fim (End)",
  "Enable preview loop": "Repetir a prévia", "Playhead timecode": "Tempo da posição atual", "Project duration": "Duração do projeto",
  "Multi-Camera Editing": "Edição multicâmera", "Mask pen tool": "Ferramenta caneta de máscara",

  // inspetor
  "Nothing selected": "Nada selecionado", "Select a clip, title or transition to edit it here.": "Selecione um clipe, título ou transição para editar aqui.",
  "KEYBOARD SHORTCUTS": "ATALHOS DO TECLADO", "Play / pause": "Reproduzir / pausar", Space: "Espaço", Shuttle: "Vaivém", "Mark in / out": "Marcar entrada / saída",
  "Blade tool": "Ferramenta de corte", "Selection tool": "Ferramenta de seleção", "Add marker": "Adicionar marcador",
  Speed: "Velocidade", Color: "Cor", AI: "IA", Transform: "Transformar", Position: "Posição", Scale: "Escala", Rotation: "Rotação", Opacity: "Opacidade",
  Blend: "Mesclagem", "Color correction": "Correção de cor", Saturation: "Saturação", Temperature: "Temperatura", "Crop & stabilize": "Cortar e estabilizar",
  "Drag to move clip": "Arraste para mover o clipe", "Aspect ratio locked": "Proporção travada",
  "Drag to resize from top left": "Arraste para redimensionar pelo canto superior esquerdo", "Drag to resize from top right": "Arraste para redimensionar pelo canto superior direito",
  "Drag to resize from bottom left": "Arraste para redimensionar pelo canto inferior esquerdo", "Drag to resize from bottom right": "Arraste para redimensionar pelo canto inferior direito",
  "Drag to resize from top": "Arraste para redimensionar pelo alto", "Drag to resize from bottom": "Arraste para redimensionar por baixo",
  "Drag to resize from left": "Arraste para redimensionar pela esquerda", "Drag to resize from right": "Arraste para redimensionar pela direita",

  // linha do tempo
  Track: "Trilha", "tracks ·": "trilhas ·", In: "Entrada", "· Out": "· Saída", "Add track": "Adicionar trilha", "Hide track": "Ocultar trilha", Lock: "Travar",
  "Selection tool (V)": "Ferramenta de seleção (V)", "Blade tool (B)": "Ferramenta de corte (B)", "Ripple trim (R)": "Aparar e fechar espaço (R)", "Slip (Y)": "Deslocar conteúdo (Y)",
  "Rolling edit (Shift+N)": "Edição de rolagem (Shift+N)", "Slide (U)": "Deslizar (U)", "Rate stretch (Shift+R)": "Esticar velocidade (Shift+R)",
  "Track select forward (A)": "Selecionar trilha adiante (A)", "Track select backward (Shift+A)": "Selecionar trilha para trás (Shift+A)", "Hand tool (H)": "Ferramenta mão (H)",
  "Zoom tool (Z)": "Ferramenta zoom (Z)", "Snap on (N)": "Encaixe ligado (N)", "Audio scrubbing on": "Áudio ao arrastar ligado", "Linked selection": "Seleção vinculada",
  "Add marker (M)": "Adicionar marcador (M)", "Split (S)": "Dividir (S)", "Delete (Del)": "Excluir (Del)", "More timeline tools": "Mais ferramentas da linha do tempo",
  "Render the whole sequence (Enter)": "Renderizar a sequência toda (Enter)", "Timeline zoom": "Zoom da linha do tempo", "Set preview In and Out points": "Definir entrada e saída da prévia",
  "Notifications": "Notificações", "Render status": "Status da renderização", "Resize media panel": "Redimensionar o painel de mídia",

  // texto e legendas
  Text: "Texto", Captions: "Legendas", Transcript: "Transcrição", QC: "Revisão", "Saved styles": "Estilos salvos", "Add plain text": "Adicionar texto simples",
  TITLES: "TÍTULOS", "See all": "Ver tudo", "LOWER THIRDS": "TERÇOS INFERIORES", "Auto captions": "Legendas automáticas", English: "Inglês", "Pop words": "Palavras em destaque",
  Classic: "Clássico", Modern: "Moderno", Bold: "Negrito", Cinematic: "Cinematográfico", Minimal: "Minimalista", "Generate captions": "Gerar legendas",
  "Caption QC: reading speed, rows, durations, gaps": "Revisão das legendas: velocidade de leitura, linhas, durações e intervalos",
  "Text & captions": "Texto e legendas",

  // efeitos
  "Drag onto a clip": "Arraste para cima de um clipe", Adjust: "Ajustes", Blur: "Desfoque", Stylize: "Estilizar", Distort: "Distorcer", Generate: "Gerar",
  Keying: "Remoção de fundo", Time: "Tempo", Immersive: "Imersivo", Creative: "Criativo", Basic: "Básico",
  "Gaussian Blur": "Desfoque gaussiano", "Gaussian blur with separate horizontal and vertical amounts": "Desfoque gaussiano com quantidade horizontal e vertical separadas",
  Sharpen: "Nitidez", "Unsharp-mask edge enhance": "Realce de bordas (máscara de nitidez)", Vignette: "Vinheta", "Darkened edges for focus": "Bordas escurecidas para dar foco",
  "Film grain": "Granulação de filme", "Analog film texture": "Textura de filme analógico", "Black & white": "Preto e branco", "Convert color to monochrome": "Converte a cor para monocromático",
  "LUT · Warm": "LUT · Quente", "A warm 3D lookup table with gentle saturation and golden highlights": "Tabela de cores 3D quente, com saturação suave e realces dourados",
  "Sample key": "Cor de amostra", "Remove green or blue screen backgrounds": "Remove fundos de tela verde ou azul",
  Glow: "Resplendor", "Bright outer halo": "Halo brilhante ao redor", Mosaic: "Mosaico", "Pixelate into solid colour blocks": "Pixeliza em blocos de cor sólida",
  Mirror: "Espelho", "Reflect horizontally, vertically or in quads": "Reflete na horizontal, na vertical ou em quadrantes", "Lens Distortion": "Distorção de lente",
  "Barrel, pincushion or fisheye warp with zoom compensation": "Distorção em barril, almofada ou olho de peixe, com compensação de zoom", "Needs analysis": "Precisa de análise",
  Stabilize: "Estabilizar", "Analyze camera shake and adjust stabilization": "Analisa a tremida da câmera e ajusta a estabilização", Brightness: "Brilho",
  "Lift midtones and highlights": "Levanta os tons médios e os realces", Contrast: "Contraste", "Punchier shadows and highlights": "Sombras e realces mais fortes",
  "Boost or mute color intensity": "Aumenta ou reduz a intensidade da cor", Sepia: "Sépia", "Warm vintage color treatment": "Tratamento de cor quente, estilo antigo",
  Invert: "Inverter", "Reverse image color values": "Inverte os valores de cor da imagem", "Tonal Balance": "Equilíbrio tonal", "Shape shadows, mids, and highlights": "Ajusta sombras, tons médios e realces",
  "Warm / cool color shift": "Desvio de cor quente / fria", Tint: "Tonalidade", "Magenta / green color shift": "Desvio de cor magenta / verde", Hue: "Matiz", "Rotate the color wheel": "Gira a roda de cores",
  "Motion Blur": "Desfoque de movimento", "Directional smear": "Borrão direcional", "Radial Blur": "Desfoque radial", "Zoom-style radial motion": "Movimento radial estilo zoom",
  "Drop Shadow": "Sombra projetada", "Cast a soft shadow": "Projeta uma sombra suave", "Chromatic Aberration": "Aberração cromática", "RGB-channel split offset": "Deslocamento dos canais RGB",
  Posterize: "Posterizar", "Reduce to a few tonal levels": "Reduz a poucos níveis de tom", "Directional Blur": "Desfoque direcional", "Blur along an angle and length": "Desfoca em um ângulo e comprimento",
  "Find Edges": "Detectar bordas", "Sketch-style edge detection": "Detecção de bordas em estilo de desenho", Emboss: "Relevo",

  // transições
  "Drop on a cut": "Solte em cima de um corte", Dissolve: "Dissolver", Wipe: "Cortina", Slide: "Deslizar", Glitch: "Falha digital", "Default duration": "Duração padrão",
  "Cross dissolve": "Dissolução cruzada", "Smooth opacity blend": "Mistura suave de opacidade", "Dip to black": "Mergulho no preto", "Fade through black": "Escurece até o preto",
  "Dip to white": "Mergulho no branco", "Fade through white": "Clareia até o branco", "Wipe left": "Cortina para a esquerda", "Directional left reveal": "Revelação direcional pela esquerda",
  "Diagonal wipe": "Cortina diagonal", "Angular reveal from the corner": "Revelação angular a partir do canto", Iris: "Íris", "Iris reveal from the center": "Revelação em íris a partir do centro",
  "New clip slides in": "O novo clipe desliza para dentro", Push: "Empurrar", "Outgoing clip is shoved off": "O clipe que sai é empurrado para fora", "Zoom in": "Aproximar",
  "Scale up and dissolve": "Amplia e dissolve", "Blur out and into the next clip": "Desfoca e entra no próximo clipe", "Whip pan": "Giro rápido", "Fast motion-blurred pan": "Giro rápido com desfoque de movimento",
  "Digital slice displacement at the cut": "Deslocamento digital em fatias no corte", "Default:": "Padrão:", "Set as default": "Definir como padrão", "Export presets": "Exportar predefinições",
  "Import presets": "Importar predefinições", "Apply Cross dissolve to all cuts": "Aplicar a dissolução cruzada em todos os cortes", "Search all transitions": "Buscar todas as transições",

  // gráficos
  Templates: "Modelos", Shapes: "Formas", Overlays: "Sobreposições", Stickers: "Figurinhas", Brand: "Marca", SHAPES: "FORMAS", "More shapes, 3D & backgrounds": "Mais formas, 3D e fundos",
  "Import SVG File": "Importar arquivo SVG", "Import & Add Sticker": "Importar e adicionar figurinha", Rectangle: "Retângulo", "Rounded rectangle": "Retângulo arredondado",
  Circle: "Círculo", Triangle: "Triângulo", Line: "Linha", Arrow: "Seta", Star: "Estrela", "Speech bubble": "Balão de fala", Graphics: "Gráficos",

  // marcadores e metadados
  Add: "Adicionar", Clear: "Limpar", Clips: "Clipes", "All types": "Todos os tipos", Comment: "Comentário", Chapter: "Capítulo", Segmentation: "Segmentação", "Web link": "Link da web",
  "All colours": "Todas as cores", "No markers yet. Press M to drop one at the playhead, or Alt-drag the ruler for a range.": "Ainda não há marcadores. Aperte M para colocar um na posição atual, ou arraste a régua com Alt para marcar um trecho.",
  Chapters: "Capítulos", "Search names and comments": "Buscar nomes e comentários",
  "Select a clip in the Project panel to edit its description, keywords, scene, shot, take and reel.": "Selecione um clipe no painel do projeto para editar descrição, palavras-chave, cena, plano, tomada e rolo.",

  // configurações do projeto
  Shortcuts: "Atalhos", Account: "Conta", PROJECT: "PROJETO", Resolution: "Resolução", "Frame rate": "Taxa de quadros", "Aspect ratio": "Proporção", "9:16 Portrait": "9:16 Vertical",
  "16:9 Landscape": "16:9 Horizontal", "Sample rate": "Taxa de amostragem", Background: "Fundo", Black: "Preto", Theme: "Tema", Dark: "Escuro", Light: "Claro",
  System: "Sistema", "Auto-save every": "Salvar automaticamente a cada", "5 minutes": "5 minutos", "Use proxy media for 4K": "Usar mídia proxy para 4K", "Hardware acceleration": "Aceleração por hardware",
  "Show waveforms on video clips": "Mostrar a onda de áudio nos clipes de vídeo", "Local storage": "Armazenamento local", "Clear cache": "Limpar o cache",
  "Use GPU rendering for the preview when available.": "Usar a placa de vídeo para a prévia quando disponível.",
};

/** O dicionário todo: o básico (menus, painéis principais) e o restante (efeitos, transições, receitas, áudio...). */
/** Nos lotes MORE_*, texto que é igual em português (kbps, Codec, 48 kHz...) pode ficar escrito: aqui é descartado, pois "trocar" por igual geraria laço. */
const changed = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([en, pt]) => en !== pt));

export const PT: Record<string, string> = { ...BASE, ...EXTRA, ...changed({ ...MORE_A, ...MORE_B, ...MORE_C, ...MORE_D, ...MORE_E, ...MORE_F, ...MORE_G, ...MORE_H }) };

/** Traduz um pedaço (um nome de efeito, de música, de trilha) dentro de uma frase; sem tradução, fica como está. */
const sub = (s: string) => translate(s) ?? s;
const TRACK_NAME = "(Vídeo|Legenda|Track \\d+)";

/** Regras geradas das frases de TEMPLATES ("•" = pedaço variável). As mais longas (mais texto fixo) vêm primeiro. */
function templateRules(): [RegExp, (m: RegExpMatchArray) => string][] {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return Object.entries(TEMPLATES)
    .sort(([a], [b]) => b.length - a.length)
    .map(([en, pt]): [RegExp, (m: RegExpMatchArray) => string] => {
      let i = 0;
      return [new RegExp(`^${en.split("•").map(esc).join("(.+?)")}$`), (m) => ((i = 0), pt.replace(/•/g, () => sub(m[++i] ?? "")))];
    });
}

/** Textos com número ou nome de arquivo no meio: o resto é fixo, o variável é preservado. */
const RULES: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^(.+)\. Drag onto a clip to apply, or double-click to apply to selected clip\.$/, (m) => `${sub(m[1]!)}. Arraste para cima de um clipe para aplicar, ou clique duas vezes para aplicar ao clipe selecionado.`],
  [/^(.+)\. Drag onto a clip edge, or double-click to apply to the selected cut\.$/, (m) => `${sub(m[1]!)}. Arraste para a ponta de um clipe para aplicar, ou clique duas vezes para aplicar ao corte selecionado.`],
  [/^Search (\d+) (adjust|blur|stylize|distort|keying|time|immersive|plugin) effects$/, (m) => `Buscar ${m[1]} efeitos de ${EFFECT_KINDS[m[2]!]}`],
  [/^Preview (.+)$/, (m) => `Ouvir ${sub(m[1]!)}`],
  [/^Add (.+) to timeline$/, (m) => `Adicionar ${sub(m[1]!)} à linha do tempo`],
  [/^(.+) audio$/, (m) => `Áudio ${sub(m[1]!)}`],
  [/^Track (\d+)$/, (m) => `Trilha ${m[1]}`],
  [new RegExp(`^Track target ${TRACK_NAME}$`), (m) => `Trilha alvo ${sub(m[1]!)}`],
  [new RegExp(`^Target ${TRACK_NAME}$`), (m) => `Alvo ${sub(m[1]!)}`],
  [new RegExp(`^Sync lock ${TRACK_NAME}$`), (m) => `Travar sincronia ${sub(m[1]!)}`],
  [/^Program frame (.+)$/, (m) => `Quadro do programa ${m[1]}`],
  [/^Background tasks: (.+)$/, (m) => `Tarefas em segundo plano: ${sub(m[1]!)}`],
  [/^(Left|Right) output: (.+)$/, (m) => `Saída ${m[1] === "Left" ? "esquerda" : "direita"}: ${m[2]}`],
  [/^Loop (.+) to (.+) • I: mark start • O: mark end • Shift\+L: toggle$/, (m) => `Repetir de ${m[1]} a ${m[2]} • I: marcar início • O: marcar fim • Shift+L: alternar`],
  [/^Go to a frame · (\d+) fps · HH:MM:SS:FF \(non-drop-frame\)\. You can also enter seconds\.$/, (m) => `Ir a um quadro · ${m[1]} qps · HH:MM:SS:FF (sem pular quadros). Você também pode digitar segundos.`],
  [/^(\d+) clips?$/, (m) => `${m[1]} ${m[1] === "1" ? "clipe" : "clipes"}`],
  [/^(\d+) items?$/, (m) => `${m[1]} ${m[1] === "1" ? "item" : "itens"}`],
  [/^(\d+) items? · (.+)$/, (m) => `${m[1]} ${m[1] === "1" ? "item" : "itens"} · ${m[2]!.replace(".", ",")}`],
  [/^(\d+) background tasks?$/, (m) => `${m[1]} ${m[1] === "1" ? "tarefa" : "tarefas"} em segundo plano`],
  [/^Effects · (\d+)$/, (m) => `Efeitos · ${m[1]}`],
  [/^Select clip (.+)$/, (m) => `Selecionar clipe ${m[1]}`],
  [/^Select media (.+)$/, (m) => `Selecionar mídia ${m[1]}`],
  [/^Trim start of (.+)$/, (m) => `Aparar o início de ${m[1]}`],
  [/^Trim end of (.+)$/, (m) => `Aparar o fim de ${m[1]}`],
  [/^From selected clip · (.+)$/, (m) => `Do clipe selecionado · ${m[1]}`],
  [/^(.+): media offline$/, (m) => `${m[1]}: mídia indisponível`],
  [new RegExp(`^${TRACK_NAME} track$`), (m) => `Trilha ${sub(m[1]!)}`],
  ...templateRules(),
];

/** Texto em português para um texto do editor, ou null se não há tradução (o chamador deixa como está). Os espaços das pontas são mantidos. */
export function translate(text: string): string | null {
  const core = text.trim();
  if (!core) return null;
  let out = Object.hasOwn(PT, core) ? PT[core]! : null;
  if (out === null) {
    for (const [re, fn] of RULES) {
      const m = core.match(re);
      if (m) {
        out = fn(m);
        break;
      }
    }
  }
  if (out === null || out === core) return null; // igual ao original: não há o que trocar (e escrever o mesmo texto geraria outra mudança, em laço)
  return text.slice(0, text.indexOf(core)) + out + text.slice(text.indexOf(core) + core.length);
}
