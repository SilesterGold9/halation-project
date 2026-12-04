import { LOOKS, type Look } from './looks';

/** O que a pessoa quer fazer. Decide o tamanho, os looks sugeridos e o gesto guiado. */
export type Goal = 'cover' | 'wall' | 'tex' | 'loop';

export interface GoalInfo {
  id: Goal;
  label: string;
  blurb: string;
  /** 'screen' = o tamanho do ecrã desta máquina */
  size: 'screen' | { w: number; h: number };
  /** ids de looks sugeridos, por ordem */
  looks: string[];
  /** o que o export final é, em palavras */
  output: string;
}

export const GOALS: GoalInfo[] = [
  { id: 'cover', label: 'Capa', blurb: 'Álbum, single, poster.', size: { w: 3000, h: 3000 }, looks: ['chrome', 'ribbon-film', 'attractor', 'mobius', 'bubble', 'marble'], output: 'PNG' },
  { id: 'wall', label: 'Wallpaper', blurb: 'Do tamanho do teu ecrã.', size: 'screen', looks: ['aurora', 'chrome', 'ribbon', 'bubble', 'sunflower', 'mobius'], output: 'PNG' },
  { id: 'tex', label: 'Textura para PSD', blurb: 'Camadas separadas, prontas a misturar.', size: { w: 2048, h: 2048 }, looks: ['marble', 'aurora', 'coral', 'halftone', 'terrain', 'chladni'], output: 'PSD' },
  { id: 'loop', label: 'Loop', blurb: 'Movimento contínuo em MP4 ou GIF.', size: { w: 1080, h: 1080 }, looks: ['aurora', 'bubble', 'coral', 'attractor', 'ribbon', 'chladni'], output: 'MP4' },
];

export const goalInfo = (g: Goal | null | undefined) => GOALS.find((x) => x.id === g) ?? GOALS[2];

export function looksFor(g: Goal): Look[] {
  return goalInfo(g)
    .looks.map((id) => LOOKS.find((l) => l.id === id))
    .filter((l): l is Look => !!l);
}

/** O mesmo look durante todo o dia, e outro amanhã. */
export function dayLook(d: Date = new Date()): Look {
  const day = Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
  return LOOKS[((day % LOOKS.length) + LOOKS.length) % LOOKS.length];
}
export const dayKey = (d: Date = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/** Cartões de "Descobre": o que a app faz e ainda não foi usado. A ação vive na UI. */
export const DISCOVER = [
  { id: 'shuffle', title: 'Surpreende-me, com memória', body: 'Nunca repete o que já viste. Escolhe Novo, Puro ou Perto, e trava a paleta se gostares dela.', cta: 'Experimenta' },
  { id: 'motion', title: 'Põe tudo a mexer', body: 'Cada camada tem a sua onda e a sua fase. Exporta um loop perfeito em MP4, GIF ou WebM.', cta: 'Abre o Movimento' },
  { id: 'looks', title: 'Looks, variações e os teus', body: 'Um só sítio para começares: looks prontos, variações do que tens e a tua biblioteca.', cta: 'Abre o Começar' },
  { id: 'palette', title: 'Tudo a um atalho', body: 'Ctrl+K encontra qualquer ação, camada ou definição. Escreve «glow» e Enter.', cta: 'Abre a paleta' },
  { id: 'formats', title: 'Vários formatos de uma vez', body: 'Wallpaper, story e quadrado do mesmo projeto, cada um reenquadrado, numa só exportação.', cta: 'Exportar formatos' },
  { id: 'cases', title: 'Para quê? Exemplos', body: 'Capas, stories e wallpapers feitos aqui, com o tamanho certo à primeira.', cta: 'Ver exemplos' },
] as const;
export type DiscoverId = (typeof DISCOVER)[number]['id'];
