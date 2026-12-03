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
    id: 'bubble',
    name: 'Bolha de sabão',
    blurb: 'Película iridescente sobre fundo escuro',
    build: () => make('Ice', [['gradient', (l) => (l.p.kind = 'radial')], ['thinfilm', (l) => (l.blend = 'screen')], ['grain', (l) => (l.p.amount = 0.2)]], 83),
  },
  {
    id: 'ribbon',
    name: 'Fita cromada',
    blurb: 'Fita 3D de metal sobre degradé escuro',
    build: () => make('Ocean', [['gradient', (l) => (l.p.kind = 'radial')], ['ribbon', (l) => ((l.p.material = 'chrome'), (l.p.twist = 2))], ['grain', (l) => (l.p.amount = 0.18)]], 91),
  },
  {
    id: 'ribbon-film',
    name: 'Fita iridescente',
    blurb: 'Película de sabão enrolada numa fita',
    build: () => make('Chrome', [['gradient', (l) => (l.p.kind = 'linear')], ['ribbon', (l) => ((l.p.material = 'film'), (l.p.twist = 3))], ['grain', (l) => (l.p.amount = 0.2)]], 97),
  },
  {
    id: 'coral',
    name: 'Coral vivo',
    blurb: 'Reação–difusão em relevo, como pele de animal',
    build: () => make('Fire', [['reaction', (l) => (l.p.preset = 'coral')], ['grain', (l) => (l.p.amount = 0.2)]], 101),
  },
  {
    id: 'attractor',
    name: 'Atrator',
    blurb: 'Milhões de pontos de uma equação caótica',
    build: () => make('Toxic', [['gradient', (l) => (l.p.kind = 'radial')], ['attractor'], ['bloom', (l) => (l.p.intensity = 0.8)], ['grain', (l) => (l.p.amount = 0.15)]], 103),
  },
  {
    id: 'chladni',
    name: 'Areia de Chladni',
    blurb: 'Padrões de ondas estacionárias numa placa',
    build: () => make('Ice', [['chladni'], ['grain', (l) => (l.p.amount = 0.15)]], 107),
  },
  {
    id: 'sunflower',
    name: 'Girassol',
    blurb: 'Filotaxia: sementes no ângulo de ouro',
    build: () => make('Sunset', [['gradient', (l) => (l.p.kind = 'radial')], ['phyllotaxis', (l) => (l.p.style = 'petals')], ['grain', (l) => (l.p.amount = 0.2)]], 109),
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
