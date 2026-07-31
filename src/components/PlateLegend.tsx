import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { fetchPlateLegend } from '../lib/api';
import type { BoundaryClass } from '../lib/api';

/**
 * Legenda dos limites de placas.
 *
 * Agrupa pelas três famílias de movimento — colidem, afastam-se, deslizam —
 * porque é isso que a cor no mapa comunica. As sete classes de Bird detalham
 * se aquilo acontece em crosta oceânica ou continental, e aparecem no clique.
 */
export function PlateLegend() {
  const [isOpen, setIsOpen] = useState(false);
  const [classes, setClasses] = useState<BoundaryClass[]>([]);

  useEffect(() => {
    fetchPlateLegend()
      .then(setClasses)
      .catch(() => setClasses([]));
  }, []);

  if (classes.length === 0) {
    return null;
  }

  const movimentos = classes.reduce<Record<string, BoundaryClass[]>>(
    (acc, item) => {
      (acc[item.movement] ??= []).push(item);
      return acc;
    },
    {},
  );

  const explicacao: Record<string, string> = {
    Convergente: 'as placas se chocam',
    Divergente: 'as placas se afastam',
    Transformante: 'as placas deslizam',
  };

  return (
    <div className="legend">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="legend__toggle"
      >
        <span className="legend__pulse" />
        <span className="legend__title">Limites de placas</span>
        {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="legend__panel"
          >
            <p className="legend__count">Clique num limite para os detalhes</p>
            <ul>
              {Object.entries(movimentos).map(([movimento, itens]) => (
                <li key={movimento}>
                  <span
                    className="legend__chip"
                    style={{ backgroundColor: itens[0].color }}
                  />
                  {movimento} — {explicacao[movimento] ?? ''}
                </li>
              ))}
            </ul>
            <p className="legend__source">Modelo PB2002, Bird (2003)</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
