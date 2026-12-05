import type { CheckControl, Control, RangeControl, SelectControl, TextControl } from './types';

type DOmit<T, K extends PropertyKey> = T extends any ? Omit<T, K> : never;
type Draft = DOmit<Control, 'g'>;

export const R = (k: string, l: string, min: number, max: number, step: number, d: number, u?: string): Draft =>
  ({ t: 'range', k, l, min, max, step, d, u }) satisfies DOmit<RangeControl, 'g'>;
/** Como R, mas o Modo Movimento não o anima (simulações caras, contagens). */
export const RS = (k: string, l: string, min: number, max: number, step: number, d: number, u?: string): Draft => ({ ...(R(k, l, min, max, step, d, u) as any), noMotion: true });
/** Como R, mas escondido no inspetor: é editado por handles no palco. */
export const RH = (k: string, l: string, min: number, max: number, step: number, d: number, u?: string): Draft => ({ ...(R(k, l, min, max, step, d, u) as any), hidden: true });
export const SEL = (k: string, l: string, o: [string, string][], d: string): Draft =>
  ({ t: 'select', k, l, o, d }) satisfies DOmit<SelectControl, 'g'>;
export const CHK = (k: string, l: string, d: boolean): Draft =>
  ({ t: 'check', k, l, d }) satisfies DOmit<CheckControl, 'g'>;

export const TXT = (k: string, l: string, d: string, multi = false, max = 200): Draft => ({ t: 'text', k, l, d, multi, max }) satisfies DOmit<TextControl, 'g'>;

/** Agrupa controlos numa secção do inspetor. */
export const group = (g: string, ...cs: Draft[]): Control[] => cs.map((c) => ({ ...c, g }) as Control);

export const NC = R('ncolors', 'Cores usadas', 2, 5, 1, 5);

/** Campo escalar partilhado por dot matrix e halftone: decide a "forma" do padrão. */
export const fieldControls = (def: string, angle = 45): Control[] =>
  group(
    'Padrão',
    SEL(
      'field',
      'Campo',
      [
        ['linear', 'Linear'],
        ['radial', 'Radial'],
        ['ring', 'Anéis'],
        ['wave', 'Onda'],
        ['spiral', 'Espiral'],
        ['noise', 'Orgânico'],
      ],
      def,
    ),
    R('fAngle', 'Ângulo', 0, 360, 1, angle, '°'),
    R('fScale', 'Escala', 0.2, 4, 0.05, 1),
    R('fX', 'Deslocar X', -0.6, 0.6, 0.01, 0),
    R('fY', 'Deslocar Y', -0.6, 0.6, 0.01, 0),
    R('fContrast', 'Contraste', 0.3, 5, 0.05, 1.5),
    CHK('fInvert', 'Inverter', false),
  );
