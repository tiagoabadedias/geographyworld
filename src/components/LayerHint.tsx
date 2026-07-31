import { AnimatePresence, motion } from 'motion/react';
import { Loader2, MousePointerClick, ZoomIn } from 'lucide-react';

export type HintKind = 'zoom' | 'click' | 'loading' | 'empty';

interface LayerHintProps {
  kind: HintKind | null;
  message: string | null;
  onZoomIn?: () => void;
}

const ICONS = {
  zoom: ZoomIn,
  click: MousePointerClick,
  loading: Loader2,
  empty: ZoomIn,
} as const;

/**
 * Aviso central sobre o globo.
 *
 * Antes esse recado vivia como uma linha pequena e apagada dentro do seletor
 * de camada, e passava despercebido: o usuário trocava de camada, não via
 * nada no mapa e concluía que os dados não existiam.
 */
export function LayerHint({ kind, message, onZoomIn }: LayerHintProps) {
  const Icon = kind ? ICONS[kind] : null;

  return (
    <AnimatePresence>
      {kind && message && (
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          className="layer-hint"
        >
          {Icon && (
            <Icon
              size={18}
              className={kind === 'loading' ? 'layer-hint__spin' : undefined}
            />
          )}
          <span>{message}</span>

          {kind === 'zoom' && onZoomIn && (
            <button type="button" onClick={onZoomIn}>
              Aproximar
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
