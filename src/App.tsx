import { useEffect, useState } from 'react';
import { Globe2 } from 'lucide-react';
import { BiomeLegend } from './components/BiomeLegend';
import { ClimatePanel } from './components/ClimatePanel';
import { ClimateTypeLegend } from './components/ClimateTypeLegend';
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
    try {
      const species = await fetchSpecies(slug);
      setSelected(species);
      focusSpecies(species);
    } catch {
      setSelected(null);
    } finally {
      setIsLoadingSpecies(false);
    }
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

      <ClimatePanel sample={climateSample} onClose={dismissClimate} />

      <SpeciesDrawer
        species={selected}
        isLoading={isLoadingSpecies}
        onClose={handleClose}
      />
    </div>
  );
}
