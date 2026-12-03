import { Activity, Flame, Aperture, Blend, Flower2, Focus, Orbit, Palette as PaletteIcon, Rainbow, Dna, Spline, Atom, AudioWaveform, Leaf, SlidersHorizontal, Sun, Zap, Grid3x3, Image as ImageIcon, CircleDot, Droplet, Droplets, Grip, Infinity as InfinityIcon, Map as MapIcon, Mountain, Shapes, Sparkles, type LucideIcon } from 'lucide-react';
import type { LayerTypeId } from '../engine/types';
import { GrainIcon } from './GrainIcon';

export const TYPE_ICONS: Record<LayerTypeId, LucideIcon> = {
  gradient: Blend,
  marble: Droplets,
  thinfilm: Rainbow,
  ribbon: Spline,
  reaction: Dna,
  attractor: Atom,
  chladni: AudioWaveform,
  phyllotaxis: Leaf,
  blobs: Shapes,
  chrome: Droplet,
  mobius: InfinityIcon,
  terrain: Mountain,
  contours: MapIcon,
  dotmatrix: Grip,
  halftone: CircleDot,
  waves: Activity,
  grain: GrainIcon as unknown as LucideIcon,
  aberration: Aperture,
  grade: SlidersHorizontal,
  bloom: Sun,
  halation: Flame,
  vignette: Focus,
  glitch: Zap,
  gradmap: PaletteIcon,
  warp: Orbit,
  kaleido: Flower2,
  image: ImageIcon,
  ditherfx: Grid3x3,
};
