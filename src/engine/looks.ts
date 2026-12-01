import { PALETTES } from './palettes';
import { emptyScene, newLayer } from './scene';
import type { Layer, LayerTypeId, Scene } from './types';

export interface Look {
  id: string;
  name: string;
  blurb: string;
  build: () => Scene;
}

const pal = (name: string) => PALETTES.find((p) => p.name === name)!.colors;

function make(paletteName: string, spec: [LayerTypeId, ((l: Layer) => void)?][], seed: number): Scene {
  const colors = pal(paletteName);
  const layers = spec.map(([type, mod], i) => {
    const l = newLayer(type, colors);
    l.seed = seed + i * 97;
    mod?.(l);
    return l;
  });
  return { ...emptyScene(), bg: colors[0], layers };
}

/** Pontos de partida prontos: cada um já é uma composição bonita para o utilizador mexer. */
export const LOOKS: Look[] = [
  {
    id: 'aurora',
    name: 'Aurora fluida',
    blurb: 'Gradiente em malha, blobs gooey e grain',
    build: () =>
      make('Vapor', [['gradient', (l) => (l.p.kind = 'mesh')], ['blobs', (l) => (l.p.goo = true)], ['grain', (l) => (l.p.amount = 0.3)]], 11),
  },
  {
    id: 'chrome',
    name: 'Chrome líquido',
    blurb: 'Metal derretido sobre fundo escuro',
    build: () => make('Toxic', [['gradient', (l) => (l.p.kind = 'mesh')], ['chrome'], ['grain', (l) => (l.p.amount = 0.25)]], 23),
  },
  {
    id: 'marble',
    name: 'Mármore psicadélico',
    blurb: 'Fluido deformado, cores a escorrer',
    build: () => make('Sunset', [['marble'], ['grain', (l) => (l.p.amount = 0.3)]], 37),
  },
  {
    id: 'halftone',
    name: 'Halftone pop',
    blurb: 'Pontos de impressão sobre gradiente',
    build: () => make('Poster', [['gradient', (l) => (l.p.kind = 'radial')], ['halftone', (l) => (l.blend = 'overlay')], ['grain', (l) => (l.p.amount = 0.35)]], 41),
  },
  {
    id: 'terrain',
    name: 'Terreno neon',
    blurb: 'Relevo 3D em linhas, estilo synthwave',
    build: () => make('Candy', [['gradient', (l) => (l.p.kind = 'linear')], ['terrain'], ['grain', (l) => (l.p.amount = 0.2)]], 53),
  },
  {
    id: 'mobius',
    name: 'Möbius',
    blurb: 'Fita 3D a flutuar num fundo suave',
    build: () => make('Ocean', [['gradient', (l) => (l.p.kind = 'mesh')], ['mobius'], ['grain', (l) => (l.p.amount = 0.25)]], 67),
  },
];
