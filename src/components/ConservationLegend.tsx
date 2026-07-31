import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { CONSERVATION_STYLES, LEGEND_ORDER } from '../lib/conservation';

interface ConservationLegendProps {
  total: number;
}

export function ConservationLegend({ total }: ConservationLegendProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="legend">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="legend__toggle"
      >
        <span className="legend__pulse" />
        <span className="legend__title">Status de conservação</span>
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
            <p className="legend__count">{total} espécies no mapa</p>
            <ul>
              {LEGEND_ORDER.map((code) => {
                const style = CONSERVATION_STYLES[code];

                return (
                  <li key={code}>
                    <span
                      className="legend__chip"
                      style={{
                        backgroundColor: style.color,
                        color: style.textColor,
                      }}
                    >
                      {style.code}
                    </span>
                    {style.label}
                  </li>
                );
              })}
            </ul>
            <p className="legend__source">Categorias da IUCN Red List</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
