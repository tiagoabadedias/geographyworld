import { Layers, Loader2 } from 'lucide-react';
import { LAYERS, layerById } from '../map/layerDefinitions';
import type { LayerId } from '../map/layerDefinitions';
import type { LayerStatus } from '../map/useGlobe';

interface LayerSelectProps {
  value: LayerId;
  onChange: (layer: LayerId) => void;
  status: LayerStatus;
  speciesTotal: number;
}

export function LayerSelect({
  value,
  onChange,
  status,
  speciesTotal,
}: LayerSelectProps) {
  const active = layerById(value);

  const detail =
    value === 'animals'
      ? `${speciesTotal} espécies`
      : status.count > 0
        ? // A vegetação são manchas no mapa, não pontos: chamar de "ponto"
          // faria o número parecer contagem de marcadores.
          `${status.count} ${value === 'vegetation' ? 'ecorregiões' : 'pontos'} nesta área`
        : null;

  return (
    <div className="layer-select">
      <label className="layer-select__field">
        <Layers size={17} style={{ color: active.color }} />
        <select
          value={value}
          onChange={(event) => onChange(event.target.value as LayerId)}
          aria-label="Escolher visualização do mapa"
        >
          {LAYERS.map((layer) => (
            <option key={layer.id} value={layer.id}>
              {layer.label}
            </option>
          ))}
        </select>
      </label>

      <div className="layer-select__info">
        <p className="layer-select__description">{active.description}</p>

        <p className="layer-select__meta">
          {status.isLoading ? (
            <>
              <Loader2 size={12} className="layer-select__spin" />
              Carregando...
            </>
          ) : (
            (status.message ?? detail ?? `Fonte: ${active.source}`)
          )}
        </p>
      </div>
    </div>
  );
}
