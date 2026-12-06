export type Surface = OffscreenCanvas | HTMLCanvasElement;
export type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

// Os parâmetros de cada camada são guardados como um mapa simples (serializa para JSON sem fricção).
// A forma de cada mapa é descrita pelo schema de controlos do respetivo tipo de camada.
export type Params = Record<string, any>;

export type LayerTypeId =
  | 'gradient'
  | 'marble'
  | 'thinfilm'
  | 'ribbon'
  | 'reaction'
  | 'attractor'
  | 'chladni'
  | 'phyllotaxis'
  | 'blobs'
  | 'chrome'
  | 'mobius'
  | 'terrain'
  | 'contours'
  | 'dotmatrix'
  | 'halftone'
  | 'waves'
  | 'grain'
  | 'aberration'
  | 'grade'
  | 'bloom'
  | 'halation'
  | 'vignette'
  | 'glitch'
  | 'gradmap'
  | 'warp'
  | 'kaleido'
  | 'image'
  | 'text'
  | 'shape'
  | 'blackhole'
  | 'ditherfx';

export interface RangeControl {
  t: 'range';
  k: string;
  l: string;
  g: string;
  min: number;
  max: number;
  step: number;
  d: number;
  u?: string;
  /** Não aparece no inspetor (é editado por handles no palco). */
  hidden?: boolean;
  /** O Modo Movimento não anima este parâmetro (ex.: simulações caras). */
  noMotion?: boolean;
}
export interface SelectControl {
  t: 'select';
  k: string;
  l: string;
  g: string;
  o: [string, string][];
  d: string;
}
export interface CheckControl {
  t: 'check';
  k: string;
  l: string;
  g: string;
  d: boolean;
}
export interface TextControl {
  t: 'text';
  k: string;
  l: string;
  g: string;
  d: string;
  /** Várias linhas (Enter) */
  multi?: boolean;
  max?: number;
}
export type Control = RangeControl | SelectControl | CheckControl | TextControl;

export interface Layer {
  id: string;
  type: LayerTypeId;
  name: string;
  visible: boolean;
  opacity: number;
  blend: string;
  blur: number;
  seed: number;
  colors: string[];
  p: Params;
  /** Só para camadas de imagem: data URL da imagem importada (já reduzida). */
  src?: string;
  /** Como esta camada se comporta no Modo Movimento (sem isto: anima como a global). */
  mo?: LayerMotion;
  /** Recortar pela camada de baixo: só aparece onde a camada base (a primeira sem recorte por baixo) tem pixels. */
  clip?: boolean;
  /** Efeitos só desta camada (pós-efeitos aplicados dentro da forma dela, antes de misturar com o resto). */
  fx?: Layer[];
}

export type Wave = 'sine' | 'noise' | 'pingpong' | 'ease';
export interface LayerMotion {
  /** false = a camada fica parada na animação */
  on?: boolean;
  wave?: Wave;
  /** múltiplo inteiro da velocidade (mantém o loop perfeito) */
  speed?: number;
  /** deslocamento no ciclo, 0..1 */
  phase?: number;
  /** multiplicador da intensidade global, 0..2 */
  amount?: number;
  /** fixa todos os parâmetros de posição */
  pinPos?: boolean;
  /** parâmetros fixos (não animam) */
  pin?: string[];
  /** ângulos de rotação completa dão voltas inteiras em vez de oscilar */
  spin?: boolean;
}

export interface Scene {
  v: 1;
  w: number;
  h: number;
  transparent: boolean;
  bg: string;
  /** Anti-banding: ruído de ±1 nível antes de quantizar a 8 bits (ligado por defeito). */
  dither: boolean;
  layers: Layer[];
}

export type DrawFn = (ctx: Ctx, w: number, h: number, layer: Layer, S: number) => void;

export interface LayerTypeDef {
  id: LayerTypeId;
  name: string;
  blurb: string;
  /** Pós-efeito: opera sobre tudo o que está por baixo em vez de desenhar a sua própria camada. */
  post?: boolean;
  /** A camada não usa a paleta de cores. */
  noColors?: boolean;
  params: Control[];
  draw: DrawFn;
  /** Pós-efeito que também pode viver como camada própria no PSD (ex.: bloom, vinheta). Devolve o modo de mistura, ou null se estes parâmetros não o permitem. */
  layerMode?: (L: Layer) => GlobalCompositeOperation | null;
  /** Desenha só o contributo do efeito em `out` (preto opaco, ou transparente à escolha), a partir do resultado `src` das camadas de baixo. */
  layerize?: LayerizeFn;
  /** Handles arrastáveis no palco, em píxeis da cena. */
  handles?: (L: Layer, w: number, h: number, S: number) => Handle[];
}

export type LayerizeFn = (src: Ctx, out: Ctx, w: number, h: number, L: Layer, S: number) => void;

export interface Handle {
  id: string;
  /** Posição no espaço da cena (px). */
  x: number;
  y: number;
  /** point = mover; ring = tamanho; radius = raio sobre um círculo guia; angle = ângulo à volta de um centro; orbit = rodar em 3D */
  kind?: 'point' | 'ring' | 'orbit' | 'angle' | 'radius';
  /** Nome curto, mostrado ao passar o rato ("Centro do gradiente"). */
  label?: string;
  /** Dica de uma linha com os modificadores ("Shift: de 15° em 15°"). */
  hint?: string;
  /** Liga com uma linha ao handle anterior. */
  join?: boolean;
  /** Linha guia desde este ponto até ao handle (ângulos e raios). */
  from?: { x: number; y: number };
  /** Círculo guia, desenhado a tracejado (raios e ângulos). */
  circle?: { x: number; y: number; r: number };
  /** Imanta ao centro, aos terços e às margens da tela (por omissão só os handles de posição). */
  snap?: boolean;
  /**
   * Parâmetros novos quando o handle vai para (x,y): a posição do handle, não a do cursor, por isso não salta ao pegar.
   * `start` = parâmetros ao pegar; (x0,y0) = onde o handle estava ao pegar.
   */
  set: (start: Params, x: number, y: number, o: { x0: number; y0: number; alt: boolean; shift: boolean; w: number; h: number; S: number }) => Params;
}

export interface RenderOptions {
  /** Renderiza só esta camada (ignora fundo e visibilidade). */
  only?: string | null;
  /** Devolve true para abortar (verificado entre camadas). */
  aborted?: () => boolean;
  /** Cede o controlo ao event loop entre camadas, para o worker poder receber cancelamentos. */
  yieldBetween?: boolean;
  /** Não aplica o dither final (preview rápido; o export aplica-o sempre). */
  skipDither?: boolean;
  onProgress?: (done: number, total: number) => void;
}
