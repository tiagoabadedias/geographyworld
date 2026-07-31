import { useCallback, useEffect, useRef, useState } from 'react';
import type { Map as MapLibreMap, GeoJSONSource } from 'maplibre-gl';
import type { Feature, Point } from 'geojson';
import {
  CLIMATE_TILES_URL,
  fetchCities,
  fetchClimate,
  fetchClimateType,
  fetchMapFeatures,
  fetchCountryPopulations,
  fetchPlateBoundaries,
  fetchVegetation,
  streamPlaces,
} from '../lib/api';
import type { Biome, ClimateReading, PlacesChunk } from '../lib/api';
import {
  CITIES_CIRCLE_LAYER,
  CITIES_SOURCE,
  CLIMATE_TYPE_LAYER,
  COUNTRIES_FILL_LAYER,
  COUNTRIES_LINE_LAYER,
  COUNTRIES_SOURCE,
  CLUSTER_COUNT_LAYER,
  CLUSTER_LAYER,
  DISTRIBUTION_POINTS_SOURCE,
  PLACES_CIRCLE_LAYER,
  PLACES_LABEL_LAYER,
  PLACES_SOURCE,
  PLATES_GLOW_LAYER,
  PLATES_LINE_LAYER,
  PLATES_SOURCE,
  SPECIES_SOURCE,
  VEGETATION_FILL_LAYER,
  VEGETATION_LINE_LAYER,
  VEGETATION_SOURCE,
  addClimateTypeLayers,
  addDistributionLayers,
  addPlateLayers,
  addPlacesLayers,
  addPopulationLayers,
  addSpeciesLayers,
  addVegetationLayers,
  createGlobe,
  setLayerVisibility,
  setPlacesColor,
} from './globe';
import { SpeciesMarkerPool } from './markers';
import { createStarfield } from './starfield';
import { layerById } from './layerDefinitions';
import type { LayerId } from './layerDefinitions';
import type { Species } from '../types/species';

interface UseGlobeOptions {
  onSelect: (slug: string) => void;
}

export interface ClimateSample {
  lat: number;
  lng: number;
  reading: ClimateReading;
}

export type HintKind = 'zoom' | 'click' | 'loading' | 'empty';

export interface LayerStatus {
  isLoading: boolean;
  /** Mensagem para o usuário: pedir zoom, informar vazio ou reportar erro. */
  message: string | null;
  /** Define o ícone e se cabe o botão de aproximar. */
  hint: HintKind | null;
  count: number;
  /** True quando o servidor cortou a resposta por excesso de pontos. */
  truncated: boolean;
}

interface UseGlobeResult {
  containerRef: React.RefObject<HTMLDivElement | null>;
  isLoading: boolean;
  error: string | null;
  focusSpecies: (species: Species) => void;
  clearSelection: () => void;
  activeLayer: LayerId;
  setActiveLayer: (layer: LayerId) => void;
  layerStatus: LayerStatus;
  /** Aproxima até o zoom mínimo da camada ativa, sem sair do lugar. */
  zoomToLayerMinimum: () => void;
  climateSample: ClimateSample | null;
  dismissClimate: () => void;
  /** Biomas visíveis agora, para a legenda da camada de vegetação. */
  biomes: Biome[];
}

/**
 * Recado enquanto as partes do recorte vão chegando.
 *
 * Mostrar quanto já veio e quanto falta é o que diferencia "está vindo" de
 * "travou" — a queixa de antes era justamente ficar diante de uma frase
 * parada sem nada acontecendo na tela.
 */
function progressMessage(count: number, chunk: PlacesChunk): string {
  const progress = `${chunk.tilesDone} de ${chunk.tilesTotal} áreas`;

  return count === 0
    ? `Consultando o OpenStreetMap... (${progress})`
    : `${count} pontos até agora... (${progress})`;
}

/** Acompanha o `width: min(100%, 520px)` da ficha no App.css. */
const DRAWER_MAX_WIDTH = 520;

/**
 * Mapa visível mínimo para valer a pena enquadrar a distribuição.
 *
 * Abaixo disso a ficha praticamente cobre a tela e o enquadramento não teria
 * o que mostrar — além de exigir uma margem maior que o próprio mapa.
 */
const MIN_FRAMING_WIDTH = 200;

/**
 * Frase do clique na camada de população.
 *
 * O ano acompanha o número dos países porque nem todos reportam ao Banco
 * Mundial no mesmo ritmo — mostrar "212 milhões" sem dizer de quando seria
 * esconder que alguns países estão alguns anos atrás.
 */
function populationMessage(
  properties: {
    name?: string;
    population?: number | null;
    country?: string | null;
    year?: number | null;
  },
  isCity: boolean,
): string {
  const nome = properties.name ?? 'Sem nome';

  if (!properties.population) {
    return `${nome} — sem população reportada`;
  }

  const numero = properties.population.toLocaleString('pt-BR');

  if (isCity) {
    const onde = properties.country ? `, ${properties.country}` : '';
    return `${nome}${onde} — ${numero} habitantes`;
  }

  const ano = properties.year ? ` (${properties.year})` : '';

  return `${nome} — ${numero} habitantes${ano}`;
}

function finalHint(count: number, chunk: PlacesChunk): HintKind | null {
  if (count === 0 || chunk.truncated || chunk.failedTiles > 0) {
    return 'empty';
  }

  return null;
}

/**
 * Recado ao fim da consulta.
 *
 * O corte por excesso de pontos e a fatia que falhou não podem passar em
 * silêncio: nos dois casos o mapa fica incompleto, e sem aviso o usuário lê o
 * que está vendo como se fosse tudo o que existe na região.
 */
function finalMessage(
  count: number,
  chunk: PlacesChunk,
  label: string,
): string | null {
  if (count === 0) {
    return `Nenhum registro de ${label.toLowerCase()} nesta região.`;
  }

  if (chunk.truncated) {
    return `Mostrando ${count} pontos — há mais nesta área. Aproxime para ver o resto.`;
  }

  if (chunk.failedTiles > 0) {
    return `Parte da região não respondeu; ${count} pontos carregados. Mova o mapa para tentar de novo.`;
  }

  return null;
}

export function useGlobe({ onSelect }: UseGlobeOptions): UseGlobeResult {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const poolRef = useRef<SpeciesMarkerPool | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeLayer, setActiveLayerState] = useState<LayerId>('animals');
  const [layerStatus, setLayerStatus] = useState<LayerStatus>({
    isLoading: false,
    message: null,
    hint: null,
    count: 0,
    truncated: false,
  });
  const [climateSample, setClimateSample] = useState<ClimateSample | null>(
    null,
  );
  /** Biomas presentes no recorte, para a legenda da camada de vegetação. */
  const [biomes, setBiomes] = useState<Biome[]>([]);

  // Handlers do mapa são registrados uma vez só; a ref evita stale closure
  // sobre a camada ativa.
  const activeLayerRef = useRef<LayerId>('animals');
  // Descarta respostas de requisições antigas quando o usuário troca de
  // camada ou move o mapa antes da anterior terminar.
  const requestIdRef = useRef(0);
  // Encerra o fluxo de eventos da consulta anterior junto com ela.
  const abortRef = useRef<AbortController | null>(null);
  // Os limites de placas não mudam: uma busca serve para a sessão inteira.
  const platesLoadedRef = useRef(false);
  // Idem para população: a geometria é fixa e o número muda uma vez por ano.
  const populationLoadedRef = useRef(false);

  // Guardado em ref para o listener do mapa nunca virar stale closure.
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) {
      return;
    }

    const map = createGlobe(containerRef.current);
    mapRef.current = map;

    const destroyStarfield = createStarfield(map, containerRef.current);

    if (import.meta.env.DEV) {
      // Facilita inspecionar camadas e fontes pelo console em desenvolvimento.
      (window as unknown as { __map: MapLibreMap }).__map = map;
    }

    let cancelled = false;

    map.on('load', () => {
      void (async () => {
        try {
          const features = await fetchMapFeatures();
          if (cancelled) {
            return;
          }

          addSpeciesLayers(map, features);
          addPlacesLayers(map);
          addVegetationLayers(map);
          addClimateTypeLayers(map, CLIMATE_TILES_URL);
          addPlateLayers(map);
          addPopulationLayers(map);
          addDistributionLayers(map);

          const pool = new SpeciesMarkerPool(map, SPECIES_SOURCE, (slug) =>
            onSelectRef.current(slug),
          );
          poolRef.current = pool;

          // Marcadores acompanham o mapa sozinhos: ficam ancorados a uma
          // coordenada e o MapLibre reposiciona a cada quadro. Só o
          // *conjunto* precisa ser recalculado, e isso muda quando o
          // clustering se refaz — ou seja, ao terminar um movimento ou
          // quando novos tiles da fonte chegam. Sincronizar a cada frame,
          // como fazíamos antes, era trabalho jogado fora.
          const scheduleSync = () => pool.sync();

          map.on('idle', scheduleSync);
          map.on('moveend', scheduleSync);
          // Oclusão muda a cada grau de rotação, então acompanha o
          // movimento inteiro, não só o fim dele.
          map.on('move', () => pool.updateOcclusion());
          map.on('sourcedata', (event) => {
            if (event.sourceId === SPECIES_SOURCE && event.isSourceLoaded) {
              scheduleSync();
            }
          });

          pool.sync();

          map.on('click', CLUSTER_LAYER, (event) => {
            const [feature] = map.queryRenderedFeatures(event.point, {
              layers: [CLUSTER_LAYER],
            });
            const clusterId = feature?.properties?.cluster_id as
              | number
              | undefined;

            if (clusterId === undefined) {
              return;
            }

            const source = map.getSource(SPECIES_SOURCE) as GeoJSONSource;
            void source.getClusterExpansionZoom(clusterId).then((zoom) => {
              map.easeTo({
                center: (feature.geometry as Point).coordinates as [
                  number,
                  number,
                ],
                zoom,
                duration: 600,
              });
            });
          });

          map.on('mouseenter', CLUSTER_LAYER, () => {
            map.getCanvas().style.cursor = 'pointer';
          });
          map.on('mouseleave', CLUSTER_LAYER, () => {
            map.getCanvas().style.cursor = '';
          });

          // Camadas do Overpass são consultadas por recorte visível, então
          // precisam ser refeitas sempre que o usuário para de mover.
          map.on('moveend', () => {
            const layer = activeLayerRef.current;
            if (layer === 'industries' || layer === 'protected') {
              void refreshPlaces(layer);
            }
            if (layer === 'vegetation') {
              void refreshVegetation();
            }
          });

          // Clique numa mancha de vegetação: diz que ecorregião é aquela.
          map.on('click', VEGETATION_FILL_LAYER, (event) => {
            if (activeLayerRef.current !== 'vegetation') {
              return;
            }

            const [feature] = map.queryRenderedFeatures(event.point, {
              layers: [VEGETATION_FILL_LAYER],
            });
            const properties = feature?.properties as
              | { name?: string; biome?: string }
              | undefined;

            if (!properties?.name) {
              return;
            }

            setLayerStatus((current) => ({
              ...current,
              hint: 'click',
              message: `${properties.name} — ${properties.biome ?? 'bioma não atribuído'}`,
            }));
          });

          map.on('mouseenter', VEGETATION_FILL_LAYER, () => {
            if (activeLayerRef.current === 'vegetation') {
              map.getCanvas().style.cursor = 'pointer';
            }
          });
          map.on('mouseleave', VEGETATION_FILL_LAYER, () => {
            map.getCanvas().style.cursor = '';
          });

          // Clique na camada de população: cidade tem prioridade sobre país,
          // porque o ponto é o alvo menor e mais difícil de acertar.
          map.on('click', (event) => {
            if (activeLayerRef.current !== 'population') {
              return;
            }

            const [cidade] = map.queryRenderedFeatures(event.point, {
              layers: [CITIES_CIRCLE_LAYER],
            });
            const [pais] = map.queryRenderedFeatures(event.point, {
              layers: [COUNTRIES_FILL_LAYER],
            });

            const alvo = cidade ?? pais;

            if (!alvo) {
              return;
            }

            const p = alvo.properties as {
              name?: string;
              population?: number | null;
              country?: string | null;
              year?: number | null;
            };

            setLayerStatus((current) => ({
              ...current,
              hint: 'click',
              message: populationMessage(p, Boolean(cidade)),
            }));
          });

          // Clique num limite de placas: diz quais se encontram e como.
          map.on('click', PLATES_LINE_LAYER, (event) => {
            if (activeLayerRef.current !== 'plates') {
              return;
            }

            const [feature] = map.queryRenderedFeatures(event.point, {
              layers: [PLATES_LINE_LAYER],
            });
            const properties = feature?.properties as
              | { between?: string; label?: string; movement?: string }
              | undefined;

            if (!properties?.between) {
              return;
            }

            setLayerStatus((current) => ({
              ...current,
              hint: 'click',
              message: `${properties.between} — ${properties.label ?? 'limite'}`,
            }));
          });

          map.on('mouseenter', PLATES_LINE_LAYER, () => {
            if (activeLayerRef.current === 'plates') {
              map.getCanvas().style.cursor = 'pointer';
            }
          });
          map.on('mouseleave', PLATES_LINE_LAYER, () => {
            map.getCanvas().style.cursor = '';
          });

          // Na camada de tipos de clima, o clique lê a classe da coordenada.
          map.on('click', (event) => {
            if (activeLayerRef.current !== 'climate-type') {
              return;
            }

            const { lat, lng } = event.lngLat;
            const requestId = ++requestIdRef.current;

            void fetchClimateType(Number(lat.toFixed(3)), Number(lng.toFixed(3)))
              .then((type) => {
                if (requestId !== requestIdRef.current) {
                  return;
                }

                setLayerStatus({
                  isLoading: false,
                  count: 0,
                  truncated: false,
                  hint: 'click',
                  message: type
                    ? `${type.name} (${type.code}) — grupo ${type.group.toLowerCase()}`
                    : 'Mar aberto: a classificação de Köppen é de clima em terra.',
                });
              })
              .catch(() => undefined);
          });

          // Na camada de clima, o globo inteiro vira alvo de clique.
          map.on('click', (event) => {
            if (activeLayerRef.current !== 'climate') {
              return;
            }

            const { lat, lng } = event.lngLat;
            const requestId = ++requestIdRef.current;
            setLayerStatus({
              isLoading: true,
              count: 0,
              truncated: false,
              hint: 'loading',
              message: 'Lendo o clima deste ponto...',
            });

            void fetchClimate(Number(lat.toFixed(3)), Number(lng.toFixed(3)))
              .then((reading) => {
                if (requestId !== requestIdRef.current) {
                  return;
                }
                setClimateSample({ lat, lng, reading });
                setLayerStatus({
                  isLoading: false,
                  count: 1,
                  truncated: false,
                  hint: null,
                  message: null,
                });
              })
              .catch(() => {
                if (requestId !== requestIdRef.current) {
                  return;
                }
                setLayerStatus({
                  isLoading: false,
                  count: 0,
                  truncated: false,
                  hint: 'empty',
                  message: 'Não foi possível ler o clima deste ponto.',
                });
              });
          });

          setIsLoading(false);
        } catch (cause) {
          if (!cancelled) {
            setError(
              cause instanceof Error
                ? cause.message
                : 'Não foi possível carregar as espécies',
            );
            setIsLoading(false);
          }
        }
      })();
    });

    return () => {
      cancelled = true;
      abortRef.current?.abort();
      destroyStarfield();
      poolRef.current?.destroy();
      poolRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  /** Enquadra a distribuição da espécie e plota as ocorrências reais. */
  const focusSpecies = (species: Species): void => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    const source = map.getSource(DISTRIBUTION_POINTS_SOURCE) as
      | GeoJSONSource
      | undefined;

    source?.setData({
      type: 'FeatureCollection',
      features: species.distribution.points.map((point) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [point.lng, point.lat] },
        properties: { year: point.year ?? null },
      })),
    });

    const bounds = species.distribution.bounds;
    const centroid = species.distribution.centroid;

    // A ficha ocupa `min(100%, 520px)` à direita, então o mapa que sobra
    // depende do tamanho da tela. A margem precisa acompanhar isso: pedir
    // mais espaço do que o mapa tem faz o MapLibre não conseguir calcular a
    // câmera e lançar.
    const width = map.getCanvas().clientWidth;
    const drawerWidth = Math.min(width, DRAWER_MAX_WIDTH);
    const visibleWidth = width - drawerWidth;

    if (bounds && visibleWidth >= MIN_FRAMING_WIDTH) {
      map.fitBounds(
        [
          [bounds.southWest.lng, bounds.southWest.lat],
          [bounds.northEast.lng, bounds.northEast.lat],
        ],
        {
          padding: {
            top: 80,
            bottom: 80,
            left: 40,
            right: drawerWidth + 40,
          },
          maxZoom: 5,
        },
      );
      return;
    }

    // No celular a ficha cobre a tela inteira: não há o que enquadrar. Centra
    // na distribuição assim mesmo, para o mapa já estar no lugar certo quando
    // o usuário fechar a ficha.
    const center =
      centroid ??
      (bounds
        ? {
            lat: (bounds.southWest.lat + bounds.northEast.lat) / 2,
            lng: (bounds.southWest.lng + bounds.northEast.lng) / 2,
          }
        : null);

    if (center) {
      map.flyTo({ center: [center.lng, center.lat], zoom: bounds ? 3 : 4 });
    }
  };

  /**
   * Busca os pontos da camada temática para o recorte visível.
   *
   * O Overpass não aguenta consulta global, então cada camada declara um
   * zoom mínimo: abaixo dele mostramos um aviso em vez de mandar uma
   * requisição que daria timeout.
   */
  const refreshPlaces = useCallback(async (layer: LayerId): Promise<void> => {
    const map = mapRef.current;
    if (!map || (layer !== 'industries' && layer !== 'protected')) {
      return;
    }

    const definition = layerById(layer);
    const zoom = map.getZoom();

    const source = map.getSource(PLACES_SOURCE) as GeoJSONSource | undefined;

    if (definition.minZoom && zoom < definition.minZoom) {
      source?.setData({ type: 'FeatureCollection', features: [] });
      setLayerStatus({
        isLoading: false,
        count: 0,
        truncated: false,
        hint: 'zoom',
        message: `Aproxime o mapa para ver ${definition.label.toLowerCase()}.`,
      });
      return;
    }

    const bounds = map.getBounds();
    const bbox = [
      bounds.getSouth(),
      bounds.getWest(),
      bounds.getNorth(),
      bounds.getEast(),
    ]
      .map((n) => n.toFixed(4))
      .join(',');

    const requestId = ++requestIdRef.current;
    // Corta a consulta anterior: sem isso, trocar de camada no meio de uma
    // busca deixava o servidor terminando um trabalho que ninguém veria.
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLayerStatus({
      isLoading: true,
      count: 0,
      truncated: false,
      hint: 'loading',
      // O Overpass costuma levar 10-20s; avisar evita a impressão de travado.
      message: 'Consultando o OpenStreetMap...',
    });

    // Acumula porque cada lote traz só os pontos novos daquela parte do
    // recorte — a fonte do MapLibre precisa da coleção inteira a cada troca.
    const collected: Feature[] = [];

    try {
      await streamPlaces(
        layer,
        bbox,
        (chunk) => {
          // Chegou tarde: o usuário já trocou de camada ou moveu o mapa.
          if (requestId !== requestIdRef.current) {
            return;
          }

          collected.push(...chunk.features);
          source?.setData({
            type: 'FeatureCollection',
            features: collected,
          });

          const partial = chunk.tilesDone < chunk.tilesTotal;

          setLayerStatus({
            isLoading: partial,
            count: collected.length,
            truncated: chunk.truncated,
            hint: partial ? 'loading' : finalHint(collected.length, chunk),
            message: partial
              ? progressMessage(collected.length, chunk)
              : finalMessage(collected.length, chunk, definition.label),
          });
        },
        controller.signal,
      );
    } catch (cause) {
      if (requestId !== requestIdRef.current || controller.signal.aborted) {
        return;
      }

      // O que já chegou continua no mapa: uma falha no fim da consulta não
      // justifica apagar os pontos que o usuário já está vendo.
      setLayerStatus({
        isLoading: false,
        count: collected.length,
        truncated: false,
        hint: 'empty',
        message:
          cause instanceof Error ? cause.message : 'Falha ao carregar camada',
      });
    }
  }, []);

  /**
   * Busca as ecorregiões do recorte visível.
   *
   * Não precisa de fluxo em lotes como as camadas do Overpass: a resposta
   * inteira chega em menos de um segundo, porque são poucas dezenas de
   * polígonos e o servidor manda a geometria já generalizada.
   */
  const refreshVegetation = useCallback(async (): Promise<void> => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    const definition = layerById('vegetation');
    const source = map.getSource(VEGETATION_SOURCE) as
      | GeoJSONSource
      | undefined;

    if (definition.minZoom && map.getZoom() < definition.minZoom) {
      source?.setData({ type: 'FeatureCollection', features: [] });
      setBiomes([]);
      setLayerStatus({
        isLoading: false,
        count: 0,
        truncated: false,
        hint: 'zoom',
        message: 'Aproxime o mapa para ver os tipos de vegetação.',
      });
      return;
    }

    const bounds = map.getBounds();
    const bbox = [
      bounds.getSouth(),
      bounds.getWest(),
      bounds.getNorth(),
      bounds.getEast(),
    ]
      .map((n) => n.toFixed(4))
      .join(',');

    const requestId = ++requestIdRef.current;
    setLayerStatus({
      isLoading: true,
      count: 0,
      truncated: false,
      hint: 'loading',
      message: 'Carregando as ecorregiões...',
    });

    try {
      const collection = await fetchVegetation(bbox);

      if (requestId !== requestIdRef.current) {
        return;
      }

      source?.setData(collection);
      setBiomes(collection.biomes);

      const empty = collection.features.length === 0;
      setLayerStatus({
        isLoading: false,
        count: collection.features.length,
        truncated: false,
        hint: empty ? 'empty' : null,
        // Vazio aqui quase sempre é oceano: as ecorregiões são terrestres.
        message: empty
          ? 'Nenhuma ecorregião nesta área — o recorte é só de mar aberto?'
          : null,
      });
    } catch (cause) {
      if (requestId !== requestIdRef.current) {
        return;
      }
      setBiomes([]);
      setLayerStatus({
        isLoading: false,
        count: 0,
        truncated: false,
        hint: 'empty',
        message:
          cause instanceof Error
            ? cause.message
            : 'Falha ao carregar a vegetação',
      });
    }
  }, []);

  /**
   * Carrega os limites de placas — uma vez só, na primeira vez que a camada é
   * escolhida.
   *
   * O planeta inteiro cabe numa resposta e o dado é de 2003: buscar de novo a
   * cada troca de camada seria repetir meio megabyte por nada.
   */
  const loadPlates = useCallback(async (): Promise<void> => {
    const map = mapRef.current;

    if (!map || platesLoadedRef.current) {
      return;
    }

    platesLoadedRef.current = true;
    setLayerStatus({
      isLoading: true,
      count: 0,
      truncated: false,
      hint: 'loading',
      message: 'Carregando os limites de placas...',
    });

    try {
      const collection = await fetchPlateBoundaries();
      const source = map.getSource(PLATES_SOURCE) as GeoJSONSource | undefined;

      source?.setData(collection);
      setLayerStatus({
        isLoading: false,
        count: collection.features.length,
        truncated: false,
        hint: 'click',
        message: 'Clique num limite para saber quais placas se encontram ali.',
      });
    } catch (cause) {
      // Deixa tentar de novo: um erro de rede não pode marcar a camada como
      // carregada para sempre.
      platesLoadedRef.current = false;
      setLayerStatus({
        isLoading: false,
        count: 0,
        truncated: false,
        hint: 'empty',
        message:
          cause instanceof Error
            ? cause.message
            : 'Falha ao carregar os limites de placas',
      });
    }
  }, []);

  /**
   * Carrega países e cidades — uma vez por sessão.
   *
   * As duas buscas vão juntas porque a camada mostra as duas leituras ao mesmo
   * tempo. `Promise.all` evita que a segunda espere a primeira à toa.
   */
  const loadPopulation = useCallback(async (): Promise<void> => {
    const map = mapRef.current;

    if (!map || populationLoadedRef.current) {
      return;
    }

    populationLoadedRef.current = true;
    setLayerStatus({
      isLoading: true,
      count: 0,
      truncated: false,
      hint: 'loading',
      message: 'Carregando população...',
    });

    try {
      const [countries, cities] = await Promise.all([
        fetchCountryPopulations(),
        fetchCities(),
      ]);

      (map.getSource(COUNTRIES_SOURCE) as GeoJSONSource | undefined)?.setData(
        countries,
      );
      (map.getSource(CITIES_SOURCE) as GeoJSONSource | undefined)?.setData(
        cities,
      );

      setLayerStatus({
        isLoading: false,
        count: cities.features.length,
        truncated: false,
        hint: 'click',
        message: 'Clique num país ou cidade para ver a população.',
      });
    } catch (cause) {
      populationLoadedRef.current = false;
      setLayerStatus({
        isLoading: false,
        count: 0,
        truncated: false,
        hint: 'empty',
        message:
          cause instanceof Error
            ? cause.message
            : 'Falha ao carregar a população',
      });
    }
  }, []);

  const setActiveLayer = useCallback(
    (layer: LayerId): void => {
      const map = mapRef.current;
      activeLayerRef.current = layer;
      setActiveLayerState(layer);
      setClimateSample(null);
      const pedeClique = layer === 'climate' || layer === 'climate-type';
      setLayerStatus({
        isLoading: false,
        count: 0,
        truncated: false,
        hint: pedeClique ? 'click' : null,
        message: pedeClique
          ? layer === 'climate'
            ? 'Clique em qualquer ponto do globo para ver o clima.'
            : 'Clique em qualquer ponto para saber o tipo de clima.'
          : null,
      });
      // Invalida requisições em voo da camada anterior.
      requestIdRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;

      if (!map) {
        return;
      }

      const showAnimals = layer === 'animals';
      poolRef.current?.setHidden(!showAnimals);
      setLayerVisibility(
        map,
        [CLUSTER_LAYER, CLUSTER_COUNT_LAYER],
        showAnimals,
      );

      const showPlaces = layer === 'industries' || layer === 'protected';
      setLayerVisibility(
        map,
        [PLACES_CIRCLE_LAYER, PLACES_LABEL_LAYER],
        showPlaces,
      );

      const showVegetation = layer === 'vegetation';
      setLayerVisibility(
        map,
        [VEGETATION_FILL_LAYER, VEGETATION_LINE_LAYER],
        showVegetation,
      );

      if (!showVegetation) {
        setBiomes([]);
      }

      setLayerVisibility(map, [CLIMATE_TYPE_LAYER], layer === 'climate-type');

      const showPlates = layer === 'plates';
      setLayerVisibility(
        map,
        [PLATES_GLOW_LAYER, PLATES_LINE_LAYER],
        showPlates,
      );

      if (showPlates) {
        void loadPlates();
      }

      const showPopulation = layer === 'population';
      setLayerVisibility(
        map,
        [
          COUNTRIES_FILL_LAYER,
          COUNTRIES_LINE_LAYER,
          CITIES_CIRCLE_LAYER,
                ],
        showPopulation,
      );

      if (showPopulation) {
        void loadPopulation();
      }

      if (showPlaces) {
        setPlacesColor(map, layerById(layer).color);
        void refreshPlaces(layer);
        return;
      }

      const source = map.getSource(PLACES_SOURCE) as GeoJSONSource | undefined;
      source?.setData({ type: 'FeatureCollection', features: [] });

      if (showVegetation) {
        void refreshVegetation();
      }
    },
    [refreshPlaces, refreshVegetation, loadPlates, loadPopulation],
  );

  const dismissClimate = useCallback(() => setClimateSample(null), []);

  /** Aproxima até o zoom mínimo da camada, mantendo o centro atual. */
  const zoomToLayerMinimum = useCallback((): void => {
    const map = mapRef.current;
    const definition = layerById(activeLayerRef.current);

    if (!map || !definition.minZoom) {
      return;
    }

    map.easeTo({ zoom: definition.minZoom, duration: 900 });
  }, []);

  /**
   * Limpa os pontos de ocorrência, mas **não** mexe na câmera.
   *
   * Devolver o globo à visão inicial fazia o usuário perder o lugar onde
   * estava explorando: bastava fechar a ficha para ser jogado de volta ao
   * planeta inteiro e ter que reencontrar a região.
   */
  const clearSelection = (): void => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    const source = map.getSource(DISTRIBUTION_POINTS_SOURCE) as
      | GeoJSONSource
      | undefined;
    source?.setData({ type: 'FeatureCollection', features: [] });
  };

  return {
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
  };
}
