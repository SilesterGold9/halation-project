export type Surface = OffscreenCanvas | HTMLCanvasElement;
export type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

// Os parâmetros de cada camada são guardados como um mapa simples (serializa para JSON sem fricção).
// A forma de cada mapa é descrita pelo schema de controlos do respetivo tipo de camada.
export type Params = Record<string, any>;

export type LayerTypeId =
  | 'gradient'
  | 'marble'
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
export type Control = RangeControl | SelectControl | CheckControl;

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
}

export interface RenderOptions {
  /** Renderiza só esta camada (ignora fundo e visibilidade). */
  only?: string | null;
  /** Devolve true para abortar (verificado entre camadas). */
  aborted?: () => boolean;
  /** Cede o controlo ao event loop entre camadas, para o worker poder receber cancelamentos. */
  yieldBetween?: boolean;
  onProgress?: (done: number, total: number) => void;
}
