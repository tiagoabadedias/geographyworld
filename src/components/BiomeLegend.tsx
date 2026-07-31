import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { Biome } from '../lib/api';

interface BiomeLegendProps {
  biomes: Biome[];
}

/**
 * Legenda dos biomas visíveis no recorte.
 *
 * Lista só o que está na tela, não os 15 biomas do mundo: uma legenda com
 * tundra e taiga enquanto se olha o Nordeste seria ruído. As cores são as
 * oficiais do RESOLVE, as mesmas que pintam os polígonos.
 */
export function BiomeLegend({ biomes }: BiomeLegendProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (biomes.length === 0) {
    return null;
  }

  return (
    <div className="legend">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="legend__toggle"
      >
        <span className="legend__pulse" />
        <span className="legend__title">Tipos de vegetação</span>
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
            <p className="legend__count">
              {biomes.length} {biomes.length === 1 ? 'bioma' : 'biomas'} nesta
              área
            </p>
            <ul>
              {biomes.map((biome) => (
                <li key={biome.name}>
                  <span
                    className="legend__chip"
                    style={{ backgroundColor: biome.color, color: 'transparent' }}
                  >
                    --
                  </span>
                  {biome.name}
                </li>
              ))}
            </ul>
            <p className="legend__source">
              Ecorregiões RESOLVE 2017 (Dinerstein et al.)
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
