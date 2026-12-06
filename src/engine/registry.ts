import { blobs, chrome } from './layers/blobs';
import { contours, marble } from './layers/field';
import { aberration, bloom, glitch, grade, halation, gradmap, kaleido, vignette, warp } from './layers/fx';
import { ditherfx } from './layers/ditherfx';
import { image } from './layers/image';
import { text } from './layers/text';
import { shape } from './layers/shape';
import { blackhole } from './layers/blackhole';
import { gradient } from './layers/gradient';
import { grain } from './layers/grain';
import { thinfilm } from './layers/film';
import { ribbon } from './layers/ribbon';
import { attractor, chladni, phyllotaxis, reaction } from './layers/science';
import { mobius } from './layers/mobius';
import { dotmatrix, halftone } from './layers/pixel';
import { terrain, waves } from './layers/terrain';
import type { LayerTypeDef, LayerTypeId } from './types';

/** Ordem em que aparecem na galeria de "adicionar camada". */
export const LAYER_TYPES: LayerTypeDef[] = [
  image,
  text,
  shape,
  gradient,
  marble,
  thinfilm,
  reaction,
  chladni,
  blackhole,
  attractor,
  phyllotaxis,
  blobs,
  chrome,
  mobius,
  ribbon,
  terrain,
  contours,
  dotmatrix,
  halftone,
  waves,
  warp,
  kaleido,
  aberration,
  glitch,
  bloom,
  halation,
  grade,
  gradmap,
  ditherfx,
  vignette,
  grain,
];

export const TYPES = Object.fromEntries(LAYER_TYPES.map((t) => [t.id, t])) as Record<LayerTypeId, LayerTypeDef>;

export const BLEND_MODES: [string, string][] = [
  ['source-over', 'Normal'],
  ['multiply', 'Multiply'],
  ['screen', 'Screen'],
  ['overlay', 'Overlay'],
  ['soft-light', 'Soft light'],
  ['hard-light', 'Hard light'],
  ['difference', 'Difference'],
  ['exclusion', 'Exclusion'],
  ['lighter', 'Add'],
  ['color-dodge', 'Color dodge'],
  ['hue', 'Hue'],
  ['color', 'Color'],
  ['luminosity', 'Luminosity'],
];
