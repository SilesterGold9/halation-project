import type { LayerTypeId } from '../engine/types';

/** Uma dica curta, mostrada uma única vez, na primeira vez que se seleciona cada tipo de camada. */
export const TIPS: Record<LayerTypeId, string> = {
  gradient: 'Em «malha» as cores formam manchas suaves.',
  marble: 'Troca a seed para outro padrão, com as mesmas cores.',
  blobs: 'Liga o «goo» para as formas se fundirem.',
  chrome: 'Metal líquido. Com um Bloom por cima, brilha.',
  mobius: 'Fita 3D. Mais voltas, mais profundidade.',
  terrain: 'Relevo em linhas. Sobe a altura para mais drama.',
  contours: 'Linhas de nível. Ficam bem sobre gradientes.',
  dotmatrix: 'Fica melhor em Overlay, sobre um gradiente.',
  halftone: 'Pontos de impressão. Experimenta o modo Overlay.',
  waves: 'Ondas finas. Com pouca opacidade dão textura.',
  grain: 'Também o podes exportar à parte: Exportar → Overlay de grão.',
  aberration: 'Separa o RGB como numa lente. Pouco chega.',
  grade: 'O acabamento. Põe-no no topo da pilha.',
  halation: 'Halo vermelho nas luzes fortes, como em película. Sobe o limiar para só as mais claras.',
  bloom: 'Faz brilhar o que é claro. Baixa o limiar para mais luz.',
  vignette: 'Escurece as margens e puxa o olhar ao centro.',
  glitch: 'Faixas deslocadas. Reduz a probabilidade para ser subtil.',
  gradmap: 'Sombras e luzes passam a usar a paleta da camada.',
  warp: 'Deforma o que está por baixo. Pouco parece líquido.',
  kaleido: 'Repete em segmentos simétricos. O zoom escolhe o recorte.',
  image: 'Os efeitos por cima funcionam na tua imagem.',
  ditherfx: 'Sobe o tamanho do ponto para um look retro.',
};
