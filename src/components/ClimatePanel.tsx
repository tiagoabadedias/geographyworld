import { AnimatePresence, motion } from 'motion/react';
import { CloudRain, Droplets, Thermometer, Wind, X } from 'lucide-react';
import type { ClimateSample } from '../map/useGlobe';

interface ClimatePanelProps {
  sample: ClimateSample | null;
  onClose: () => void;
}

function formatCoordinate(value: number, positive: string, negative: string) {
  return `${Math.abs(value).toFixed(2)}° ${value >= 0 ? positive : negative}`;
}

export function ClimatePanel({ sample, onClose }: ClimatePanelProps) {
  return (
    <AnimatePresence>
      {sample && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          className="climate"
        >
          <header className="climate__header">
            <div>
              <h3>Tempo agora</h3>
              <p>
                {formatCoordinate(sample.lat, 'N', 'S')},{' '}
                {formatCoordinate(sample.lng, 'L', 'O')}
              </p>
            </div>
            <button type="button" onClick={onClose} aria-label="Fechar">
              <X size={16} />
            </button>
          </header>

          <ul className="climate__grid">
            <li>
              <Thermometer size={16} />
              <strong>
                {sample.reading.temperature ?? '—'}
                <span>°C</span>
              </strong>
              Temperatura
            </li>
            <li>
              <Droplets size={16} />
              <strong>
                {sample.reading.humidity ?? '—'}
                <span>%</span>
              </strong>
              Umidade
            </li>
            <li>
              <CloudRain size={16} />
              <strong>
                {sample.reading.precipitation ?? '—'}
                <span>mm</span>
              </strong>
              Precipitação
            </li>
            <li>
              <Wind size={16} />
              <strong>
                {sample.reading.windSpeed ?? '—'}
                <span>km/h</span>
              </strong>
              Vento
            </li>
          </ul>

          <p className="climate__source">Open-Meteo · horário local do ponto</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
