export type Period = 'late' | 'morning' | 'afternoon' | 'evening' | 'night';

export const periodOf = (h: number): Period => (h < 5 ? 'late' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : h < 21 ? 'evening' : 'night');

/** Saudação conforme a hora. */
export function greetingFor(h: number, name: string): string {
  const n = name.trim();
  const p = periodOf(h);
  const base = p === 'late' ? 'Ainda acordado' : p === 'morning' ? 'Bom dia' : p === 'afternoon' ? 'Boa tarde' : 'Boa noite';
  if (p === 'late') return n ? `${base}, ${n}?` : `${base}?`;
  return n ? `${base}, ${n}.` : `${base}.`;
}

const COMMON = [
  'Halation: quando a luz transborda para a sombra.',
  'Uma camada de cada vez.',
  'O grão é o que faz a imagem respirar.',
  'Se ficar bom, exporta. Se ficar feio, Ctrl+Z.',
  'Mexe num slider. Só para ver.',
  'Hoje a cor manda.',
];
const BY: Record<Period, string[]> = {
  late: ['A esta hora só os halos estão acordados.', 'Madrugada: a hora do chrome.', 'O ecrã brilha, o resto dorme.'],
  morning: ['O dia ainda está em branco. Pinta-o.', 'Primeira camada do dia.', 'Luz nova, ideias novas.'],
  afternoon: ['A luz da tarde pede um gradiente quente.', 'Meio do dia, meio do degradé.', 'O que vamos fazer brilhar hoje?'],
  evening: ['Hora dourada. Aproveita a luz.', 'O pôr do sol já fez metade do trabalho.', 'Ember a descer, ideias a subir.'],
  night: ['Os melhores glows nascem à noite.', 'Escuro, silêncio e um halo.', 'A noite é a melhor tela.'],
};
export const phrasesFor = (p: Period) => [...BY[p], ...COMMON];

export const SKY: Record<Period, { sky: string; orb: string; glow: string; stars: boolean; moon: boolean }> = {
  late: { sky: 'linear-gradient(165deg,#0a0c24 0%,#1a1240 55%,#0e0a1f 100%)', orb: '#e6ebff', glow: '#6b7bff', stars: true, moon: true },
  morning: { sky: 'linear-gradient(165deg,#ffd7aa 0%,#ff9a5c 45%,#8a3320 100%)', orb: '#fff4d9', glow: '#ffc27a', stars: false, moon: false },
  afternoon: { sky: 'linear-gradient(165deg,#ffe29a 0%,#ffa23f 42%,#b8441a 100%)', orb: '#fffbe8', glow: '#ffd36b', stars: false, moon: false },
  evening: { sky: 'linear-gradient(165deg,#ffa066 0%,#e0407a 50%,#2e1030 100%)', orb: '#ffd9a8', glow: '#ff7a4a', stars: false, moon: false },
  night: { sky: 'linear-gradient(165deg,#1d1438 0%,#100b24 55%,#050308 100%)', orb: '#eef0ff', glow: '#7d6bff', stars: true, moon: true },
};

/** Posição do sol/lua (0..1) ao longo do arco, conforme a hora. */
export function arcOf(h: number): number {
  const day = h >= 6 && h < 18;
  return day ? (h - 6) / 12 : (((h - 18 + 24) % 24) / 12);
}
