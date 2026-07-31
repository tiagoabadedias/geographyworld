import { useEffect, useState } from 'react';
import { Globe2 } from 'lucide-react';
import { BiomeLegend } from './components/BiomeLegend';
import { ClimatePanel } from './components/ClimatePanel';
import { ClimateTypeLegend } from './components/ClimateTypeLegend';
import { PlateLegend } from './components/PlateLegend';
import { ConservationLegend } from './components/ConservationLegend';
import { LayerHint } from './components/LayerHint';
import { LayerSelect } from './components/LayerSelect';
import { SearchBar } from './components/SearchBar';
import { SpeciesDrawer } from './components/SpeciesDrawer';
import { fetchSpecies, listSpecies } from './lib/api';
import { useGlobe } from './map/useGlobe';
import type { Species } from './types/species';
import 'maplibre-gl/dist/maplibre-gl.css';
import './App.css';

export default function App() {
  const [selected, setSelected] = useState<Species | null>(null);
  const [isLoadingSpecies, setIsLoadingSpecies] = useState(false);
  const [total, setTotal] = useState(0);

  const {
    containerRef,
    isLoading,
    error,
    focusSpecies,
    clearSelection,
    activeLayer,
    setActiveLayer,
    layerStatus,
    zoomToLayerMinimum,
    climateSample,
    dismissClimate,
    biomes,
  } = useGlobe({
    onSelect: (slug) => void openSpecies(slug),
  });

  async function openSpecies(slug: string): Promise<void> {
    setIsLoadingSpecies(true);

    let species: Species;

    try {
      species = await fetchSpecies(slug);
    } catch {
      setSelected(null);
      return;
    } finally {
      setIsLoadingSpecies(false);
    }

    setSelected(species);

    // Mover a câmera fica fora do try de propósito: é enfeite, e uma falha
    // aqui não pode derrubar a ficha que já chegou. Era o que acontecia no
    // celular — a ficha abria e sumia sozinha, sem erro nenhum aparecendo,
    // porque a exceção do enquadramento caía no catch da busca.
    focusSpecies(species);
  }

  useEffect(() => {
    // Só o total interessa aqui; limit=1 evita baixar o catálogo inteiro.
    listSpecies(1)
      .then((page) => setTotal(page.total))
      .catch(() => setTotal(0));
  }, []);

  const handleClose = () => {
    setSelected(null);
    // Só apaga os pontos de ocorrência: a câmera fica onde o usuário deixou.
    clearSelection();
  };

  return (
    <div className="app">
      <div ref={containerRef} className="app__map" />

      <header className="app__header">
        <div className="brand">
          <Globe2 size={22} />
          <span>Geography World</span>
        </div>
        <SearchBar onSelect={(slug) => void openSpecies(slug)} />
      </header>

      <LayerSelect
        value={activeLayer}
        onChange={setActiveLayer}
        status={layerStatus}
        speciesTotal={total}
      />

      <LayerHint
        kind={layerStatus.hint}
        message={layerStatus.message}
        onZoomIn={zoomToLayerMinimum}
      />

      {isLoading && (
        <div className="app__overlay">
          <div className="app__spinner" />
          <p>Carregando o globo...</p>
        </div>
      )}

      {error && (
        <div className="app__overlay app__overlay--error">
          <p>{error}</p>
          <p className="app__hint">
            A API está no ar em <code>localhost:3333</code>?
          </p>
        </div>
      )}

      {activeLayer === 'animals' && <ConservationLegend total={total} />}

      {activeLayer === 'vegetation' && <BiomeLegend biomes={biomes} />}

      {activeLayer === 'climate-type' && <ClimateTypeLegend />}

      {activeLayer === 'plates' && <PlateLegend />}

      <ClimatePanel sample={climateSample} onClose={dismissClimate} />

      <SpeciesDrawer
        species={selected}
        isLoading={isLoadingSpecies}
        onClose={handleClose}
      />
    </div>
  );
}
