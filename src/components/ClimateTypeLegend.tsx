import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { fetchClimateTypeLegend } from '../lib/api';
import type { ClimateType } from '../lib/api';

/**
 * Legenda dos tipos de clima.
 *
 * São 30 classes — lista demais para uma coluna de cores. Mostra os cinco
 * grupos de Köppen (tropical, árido, temperado, continental, polar), que é o
 * nível em que as pessoas pensam clima, e deixa o nome exato para o clique no
 * mapa.
 */
export function ClimateTypeLegend() {
  const [isOpen, setIsOpen] = useState(false);
  const [types, setTypes] = useState<ClimateType[]>([]);

  useEffect(() => {
    fetchClimateTypeLegend()
      .then(setTypes)
      .catch(() => setTypes([]));
  }, []);

  if (types.length === 0) {
    return null;
  }

  const grupos = types.reduce<Record<string, ClimateType[]>>((acc, type) => {
    (acc[type.group] ??= []).push(type);
    return acc;
  }, {});

  return (
    <div className="legend">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="legend__toggle"
      >
        <span className="legend__pulse" />
        <span className="legend__title">Tipos de clima</span>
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
            <p className="legend__count">Clique no mapa para o tipo exato</p>
            <ul>
              {Object.entries(grupos).map(([grupo, classes]) => (
                <li key={grupo}>
                  <span className="legend__chip legend__chip--split">
                    {classes.map((type) => (
                      <i
                        key={type.code}
                        style={{ backgroundColor: type.color }}
                        title={`${type.code} — ${type.name}`}
                      />
                    ))}
                  </span>
                  {grupo}
                </li>
              ))}
            </ul>
            <p className="legend__source">
              Köppen-Geiger 1991-2020, Beck et al. 2023
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
