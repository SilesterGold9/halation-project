import { Lightbulb } from 'lucide-react';
import { motion } from 'motion/react';
import type { LayerTypeId } from '../engine/types';
import { useOnboarding } from '../state/onboarding';
import { useProgress } from '../state/progress';
import { TIPS } from './tips';

/** Dica de primeira utilização no topo do inspetor. Só aparece uma vez por tipo de camada. */
export function TipCard({ type }: { type: LayerTypeId }) {
  const mode = useOnboarding((s) => s.mode);
  const seen = useProgress((s) => s.tips.includes(type));
  const see = useProgress((s) => s.seeTip);
  if (mode !== null || seen) return null;
  return (
    <motion.div className="ltip" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 460, damping: 32 }}>
      <Lightbulb size={16} aria-hidden />
      <p>{TIPS[type]}</p>
      <button className="btn sm solid" onClick={() => see(type)}>
        Entendi
      </button>
    </motion.div>
  );
}
