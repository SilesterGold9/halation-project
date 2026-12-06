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
  {
    id: 'capa-colagem',
    name: 'Capa colagem',
    blurb: 'Fundo de colagem com título cheio de textura e contorno fantasma',
    build: () => {
      const sc = make(
        'Aurora',
        [
          ['gradient', (l) => (l.p.kind = 'mesh')],
          ['halftone', (l) => ((l.blend = 'overlay'), (l.opacity = 0.6))],
          ['shape', (l) => Object.assign(l.p, { kind: 'daisy', size: 0.3, x: -0.62, y: 0.22, count: 14 })],
          ['shape', (l) => Object.assign(l.p, { kind: 'checker', size: 0.36, x: 0.7, y: -0.18, cells: 6, rot: 12 })],
          ['text', (l) => ((l.name = 'Título'), (l.colors = ['#f5f1e6', '#f5f1e6', '#f5f1e6', '#f5f1e6', '#f5f1e6']), Object.assign(l.p, { text: 'TÍTULO', font: 'anton', size: 0.46, y: -0.02 }))],
          ['marble', (l) => ((l.name = 'Textura no título'), (l.clip = true))],
          ['grain', (l) => (l.p.amount = 0.3)],
        ],
        131,
      );
      return { ...sc, w: 1920, h: 1080 };
    },
  },
  {
    id: 'capa-vermelho',
    name: 'Capa vermelha',
    blurb: 'Preto e vermelho com título enorme e contorno desfasado',
    build: () => {
      const sc = make(
        'Poster',
        [
          ['gradient', (l) => (l.p.kind = 'radial')],
          ['halftone', (l) => (l.blend = 'overlay')],
          ['text', (l) => ((l.name = 'Título'), (l.colors = ['#120000', '#120000', '#f5f5f5', '#120000', '#120000']), Object.assign(l.p, { text: 'TÍTULO', font: 'archivo', size: 0.3, y: 0.08, ghost: true, gx: 0.018, gy: 0.018, gw: 0.003 }))],
          ['text', (l) => ((l.name = 'Subtítulo'), (l.colors = ['#f5f5f5', '#f5f5f5', '#f5f5f5', '#f5f5f5', '#f5f5f5']), Object.assign(l.p, { text: 'SUBTÍTULO AQUI', font: 'bebas', size: 0.09, y: -0.32, track: 0.12 }))],
          ['grain', (l) => (l.p.amount = 0.35)],
        ],
        137,
      );
      return { ...sc, w: 1920, h: 1080 };
    },
  },
  {
    id: 'cartaz-serifa',
    name: 'Cartaz clássico',
    blurb: 'Serifa grande sobre um fundo de mármore, com grão de impressão',
    build: () => {
      const sc = make(
        'Earth',
        [
          ['marble'],
          ['shape', (l) => Object.assign(l.p, { kind: 'ring', size: 0.9, inner: 0.97, x: 0, y: 0, line: false })],
          ['text', (l) => ((l.name = 'Título'), (l.colors = ['#f6f1e4', '#10150d', '#f6f1e4', '#f6f1e4', '#f6f1e4']), Object.assign(l.p, { text: 'Título\nem duas linhas', font: 'playfair', size: 0.09, lineH: 1.1, y: 0, mode: 'both', strokeW: 0.008 }))],
          ['grain', (l) => (l.p.amount = 0.3)],
        ],
        149,
      );
      return { ...sc, w: 1080, h: 1350 };
    },
  },
  {
    id: 'gargantua',
    name: 'Gargantua',
    blurb: 'Buraco negro com disco de acreção e halo de lente, em tons quentes',
    build: () => {
      const sc = make(
        'Fire',
        [
          ['blackhole', (l) => ((l.colors = ['#1a0a02', '#8a3a0c', '#e8862a', '#ffd9a0', '#fff8ea']), Object.assign(l.p, { size: 0.24, tilt: 84, discOut: 7, bright: 2.6, stars: 0.5, y: 0.02 }))],
          ['bloom', (l) => Object.assign(l.p, { threshold: 0.55 })],
          ['grain', (l) => (l.p.amount = 0.22)],
        ],
        211,
      );
      return { ...sc, bg: '#020104', transparent: false, w: 1920, h: 1080 };
    },
  },
  {
    id: 'quasar',
    name: 'Quasar azul',
    blurb: 'Buraco negro visto mais de cima, com disco azul e estrelas deformadas',
    build: () => {
      const sc = make(
        'Aurora',
        [
          ['blackhole', (l) => ((l.colors = ['#030a1c', '#0d4d8a', '#2aa4e8', '#a8e4ff', '#f2fbff']), Object.assign(l.p, { size: 0.2, tilt: 62, rot: 18, discOut: 6, bright: 2.4, doppler: 0.5, stars: 0.7, lens: 1.2 }))],
          ['bloom', (l) => Object.assign(l.p, { threshold: 0.5 })],
          ['grain', (l) => (l.p.amount = 0.2)],
        ],
        223,
      );
      return { ...sc, bg: '#01030a', transparent: false, w: 1920, h: 1080 };
    },
  },
];
