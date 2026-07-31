import {
  AttributionControl,
  FullscreenControl,
  GeolocateControl,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
} from 'maplibre-gl';
// eslint-disable-next-line import/no-unresolved -- sufixo do Vite, resolvido no build
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { DataDrivenPropertyValueSpecification } from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';

/**
 * Diz ao MapLibre onde está o worker empacotado.
 *
 * A biblioteca monta a URL do worker em tempo de execução, concatenando o
 * nome do arquivo — um padrão que o empacotador não consegue rastrear. Em
 * desenvolvimento passa despercebido, porque o Vite serve o arquivo direto do
 * node_modules; no build de produção o arquivo simplesmente não era emitido,
 * o worker dava 404 e o mapa nunca terminava de carregar.
 *
 * O sufixo `?worker&url` faz o Vite empacotar o worker com as dependências
 * dele e devolver a URL final — copiar o arquivo solto não bastaria, porque
 * ele importa um chunk compartilhado.
 */
setWorkerUrl(maplibreWorkerUrl);

export const SPECIES_SOURCE = 'species';
export const CLUSTER_LAYER = 'clusters';
export const CLUSTER_COUNT_LAYER = 'cluster-count';
export const UNCLUSTERED_LAYER = 'unclustered-point';

export const DISTRIBUTION_POINTS_SOURCE = 'distribution-points';
export const DISTRIBUTION_POINTS_LAYER = 'distribution-points-layer';

/**
 * Tiles vetoriais gratuitos e sem chave. Trocar por Protomaps self-hosted
 * se um dia precisar de controle total sobre o estilo.
 */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

/**
 * Deixa o planeta com cores vivas, no espírito do `outdoors-v12` do Mapbox:
 * oceano azul forte e continentes com relevo saturado.
 *
 * No zoom do globo quem pinta a terra é a camada raster `natural_earth`
 * (relevo sombreado do Natural Earth 2), que vem discreta demais — opacidade
 * 0.6 e sem saturação. Mexer no estilo é de graça em runtime; a alternativa
 * de jogar um `filter: saturate()` no canvas custaria um passe de composição
 * a cada quadro.
 */
/** Azul do oceano, um pouco mais luminoso que o do estilo original. */
const OCEAN = '#4d9ee0';

function applyVividPalette(map: MapLibreMap): void {
  if (map.getLayer('natural_earth')) {
    map.setPaintProperty('natural_earth', 'raster-saturation', 0.55);
    map.setPaintProperty('natural_earth', 'raster-contrast', 0.05);
    // Levanta o preto do relevo sombreado: as sombras do Natural Earth
    // apagavam o planeta visto de longe, e é o que separa uma Terra
    // iluminada de uma silhueta escura no espaço.
    map.setPaintProperty('natural_earth', 'raster-brightness-min', 0.12);
    map.setPaintProperty('natural_earth', 'raster-opacity', [
      'interpolate',
      ['exponential', 1.5],
      ['zoom'],
      0,
      1,
      6,
      0.12,
    ]);
  }

  if (map.getLayer('water')) {
    map.setPaintProperty('water', 'fill-color', OCEAN);
  }

  for (const id of ['waterway_river', 'waterway_other', 'waterway_tunnel']) {
    if (map.getLayer(id)) {
      map.setPaintProperty(id, 'line-color', OCEAN);
    }
  }

  if (map.getLayer('landcover_wood')) {
    map.setPaintProperty('landcover_wood', 'fill-color', 'hsla(98,70%,60%,0.8)');
  }

  if (map.getLayer('landcover_grass')) {
    map.setPaintProperty('landcover_grass', 'fill-color', 'rgba(158,209,124,1)');
  }

  if (map.getLayer('park')) {
    map.setPaintProperty('park', 'fill-color', '#c3e0a0');
  }
}

export function createGlobe(container: HTMLElement): MapLibreMap {
  const isMobile = window.innerWidth < 768;

  const map = new MapLibreMap({
    container,
    style: STYLE_URL,
    center: [0, 20],
    zoom: isMobile ? 1.2 : 2.3,
    attributionControl: false,
    // O globo já gira em dois eixos; permitir pitch por toque atrapalha
    // mais do que ajuda no celular.
    touchPitch: false,
  });

  map.on('style.load', () => {
    // Projeção esférica: é isto que transforma o mapa plano em Terra.
    map.setProjection({ type: 'globe' });

    applyVividPalette(map);

    // Atmosfera: halo azul na borda do planeta e espaço escuro em volta.
    // O azul forte no horizonte é o equivalente ao `high-color` do Mapbox,
    // que dá o anel luminoso em volta da Terra.
    map.setSky({
      'sky-color': '#080814',
      // Mistura mais curta: o azul do horizonte fica concentrado na borda do
      // planeta em vez de se dissolver no preto, o que é o que dá o anel
      // luminoso em volta da Terra.
      'sky-horizon-blend': 0.3,
      'horizon-color': '#5aa9ff',
      'horizon-fog-blend': 0.3,
      'fog-color': '#e2f0ff',
      'fog-ground-blend': 0.4,
      'atmosphere-blend': [
        'interpolate',
        ['linear'],
        ['zoom'],
        // Atmosfera forte no globo inteiro, some ao aproximar do chão.
        0,
        1,
        6,
        0.6,
        10,
        0,
      ],
    });
  });

  map.addControl(
    new NavigationControl({ visualizePitch: false }),
    'bottom-right',
  );
  map.addControl(
    new GeolocateControl({ trackUserLocation: false }),
    'bottom-right',
  );
  map.addControl(new FullscreenControl(), 'bottom-right');
  map.addControl(
    new AttributionControl({ compact: true }),
    'bottom-left',
  );

  return map;
}

export function addSpeciesLayers(
  map: MapLibreMap,
  data: FeatureCollection,
): void {
  map.addSource(SPECIES_SOURCE, {
    type: 'geojson',
    data,
    cluster: true,
    clusterMaxZoom: 14,
    clusterRadius: 50,
  });

  map.addLayer({
    id: CLUSTER_LAYER,
    type: 'circle',
    source: SPECIES_SOURCE,
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': [
        'step',
        ['get', 'point_count'],
        '#7b9d54',
        10,
        '#E88D36',
        30,
        '#D81E05',
      ],
      'circle-radius': ['step', ['get', 'point_count'], 20, 10, 28, 30, 36],
      'circle-stroke-width': 3,
      'circle-stroke-color': '#F5F0E6',
      'circle-opacity': 0.92,
    },
  });

  map.addLayer({
    id: CLUSTER_COUNT_LAYER,
    type: 'symbol',
    source: SPECIES_SOURCE,
    filter: ['has', 'point_count'],
    layout: {
      'text-field': '{point_count_abbreviated}',
      'text-font': ['Noto Sans Bold'],
      'text-size': 14,
    },
    paint: { 'text-color': '#ffffff' },
  });

  /**
   * Camada invisível de propósito.
   *
   * Ela não desenha nada: serve de âncora consultável. Os pinos com foto do
   * animal são elementos DOM (Marker), e é `queryRenderedFeatures` sobre esta
   * camada que diz quais deles devem existir a cada quadro — assim o
   * clustering do MapLibre continua mandando em quem aparece.
   */
  map.addLayer({
    id: UNCLUSTERED_LAYER,
    type: 'circle',
    source: SPECIES_SOURCE,
    filter: ['!', ['has', 'point_count']],
    paint: { 'circle-radius': 1, 'circle-opacity': 0 },
  });
}

export const PLACES_SOURCE = 'places';
export const PLACES_CIRCLE_LAYER = 'places-circle';
export const PLACES_LABEL_LAYER = 'places-label';

/**
 * Camada genérica para os dados temáticos do OpenStreetMap (indústrias,
 * áreas protegidas). Começa vazia; a cor muda conforme o preset ativo.
 */
export function addPlacesLayers(map: MapLibreMap): void {
  map.addSource(PLACES_SOURCE, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });

  map.addLayer({
    id: PLACES_CIRCLE_LAYER,
    type: 'circle',
    source: PLACES_SOURCE,
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 3, 14, 9],
      'circle-color': '#b45309',
      'circle-opacity': 0.8,
      'circle-stroke-width': 1.5,
      'circle-stroke-color': '#F5F0E6',
    },
  });

  map.addLayer({
    id: PLACES_LABEL_LAYER,
    type: 'symbol',
    source: PLACES_SOURCE,
    // Só rotula com zoom alto, senão vira uma mancha ilegível de texto.
    minzoom: 11,
    layout: {
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Regular'],
      'text-size': 11,
      'text-offset': [0, 1.2],
      'text-anchor': 'top',
      'text-max-width': 12,
    },
    paint: {
      'text-color': '#3E2B1F',
      'text-halo-color': '#F5F0E6',
      'text-halo-width': 1.5,
    },
  });
}

export const VEGETATION_SOURCE = 'vegetation';
export const VEGETATION_FILL_LAYER = 'vegetation-fill';
export const VEGETATION_LINE_LAYER = 'vegetation-line';

/**
 * Primeira camada de texto do estilo.
 *
 * As ecorregiões entram *abaixo* dela: um polígono do tamanho do Cerrado
 * desenhado por cima apagaria os nomes de cidades e rios, e o usuário
 * perderia a referência de onde está olhando.
 */
function firstSymbolLayer(map: MapLibreMap): string | undefined {
  return map.getStyle().layers?.find((layer) => layer.type === 'symbol')?.id;
}

/**
 * Manchas de vegetação: cada ecorregião pintada com a cor oficial do bioma a
 * que pertence, que vem junto de cada feição.
 */
export function addVegetationLayers(map: MapLibreMap): void {
  map.addSource(VEGETATION_SOURCE, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });

  const beforeId = firstSymbolLayer(map);

  map.addLayer(
    {
      id: VEGETATION_FILL_LAYER,
      type: 'fill',
      source: VEGETATION_SOURCE,
      paint: {
        'fill-color': ['get', 'color'],
        // Translúcido de propósito: o relevo e a hidrografia do mapa base
        // continuam legíveis por baixo, e é o cruzamento dos dois que explica
        // por que a vegetação muda ali.
        'fill-opacity': 0.45,
      },
    },
    beforeId,
  );

  map.addLayer(
    {
      id: VEGETATION_LINE_LAYER,
      type: 'line',
      source: VEGETATION_SOURCE,
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 1.2,
        'line-opacity': 0.9,
      },
    },
    beforeId,
  );
}

export const CLIMATE_TYPE_SOURCE = 'climate-type';
export const CLIMATE_TYPE_LAYER = 'climate-type-raster';

/**
 * Mapa de tipos de clima, servido pela API como tiles PNG.
 *
 * É raster e não vetor porque o dado nasce numa grade de células, não em
 * polígonos: vetorizar 6,5 milhões de células viraria dezenas de milhares de
 * formas para desenhar o mesmo desenho.
 *
 * Entra abaixo dos rótulos, como a vegetação, para os nomes do mapa base
 * continuarem legíveis por cima da cor.
 */
export function addClimateTypeLayers(map: MapLibreMap, tilesUrl: string): void {
  map.addSource(CLIMATE_TYPE_SOURCE, {
    type: 'raster',
    tiles: [tilesUrl],
    tileSize: 256,
    // Além disso a célula de ~11 km só viraria quadrado maior; o MapLibre
    // reaproveita o tile do zoom 10 ampliado, poupando trabalho do servidor.
    maxzoom: 10,
    attribution:
      '<a href="https://doi.org/10.1038/s41597-023-02549-6">Köppen-Geiger, Beck et al. 2023</a>',
  });

  map.addLayer(
    {
      id: CLIMATE_TYPE_LAYER,
      type: 'raster',
      source: CLIMATE_TYPE_SOURCE,
      // Nasce escondida: as outras camadas começam com a fonte vazia e por
      // isso não aparecem sozinhas, mas esta busca tiles do servidor assim
      // que é criada — sem isso o globo abria coberto de cores de clima na
      // camada de animais.
      layout: { visibility: 'none' },
      paint: { 'raster-opacity': 0.55 },
    },
    firstSymbolLayer(map),
  );
}

export const PLATES_SOURCE = 'plates';
export const PLATES_LINE_LAYER = 'plates-line';
export const PLATES_GLOW_LAYER = 'plates-glow';

/**
 * Limites de placas tectônicas.
 *
 * São duas camadas sobre a mesma fonte: um traço largo e translúcido por
 * baixo, que dá o brilho, e a linha nítida por cima. Só a linha nítida
 * responde ao clique — o brilho é enfeite e captaria toques longe do limite.
 *
 * A cor vem de cada feição (`color`), definida pelo servidor a partir do
 * movimento: convergente, divergente ou transformante.
 */
export function addPlateLayers(map: MapLibreMap): void {
  map.addSource(PLATES_SOURCE, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });

  map.addLayer({
    id: PLATES_GLOW_LAYER,
    type: 'line',
    source: PLATES_SOURCE,
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['get', 'color'],
      'line-width': ['interpolate', ['linear'], ['zoom'], 1, 5, 6, 12],
      'line-opacity': 0.25,
      'line-blur': 4,
    },
  });

  map.addLayer({
    id: PLATES_LINE_LAYER,
    type: 'line',
    source: PLATES_SOURCE,
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['get', 'color'],
      'line-width': ['interpolate', ['linear'], ['zoom'], 1, 1.4, 6, 3],
    },
  });
}

export const COUNTRIES_SOURCE = 'population-countries';
export const COUNTRIES_FILL_LAYER = 'population-countries-fill';
export const COUNTRIES_LINE_LAYER = 'population-countries-line';
export const CITIES_SOURCE = 'population-cities';
export const CITIES_CIRCLE_LAYER = 'population-cities-circle';

/**
 * Escala de cor por população total do país.
 *
 * Os cortes são por ordem de grandeza, não lineares: a distância entre um país
 * de 1 milhão e um de 10 milhões importa tanto quanto a entre 100 milhões e 1
 * bilhão, e uma escala linear jogaria quase todo mundo na mesma cor por causa
 * da Índia e da China.
 */
const POPULATION_COLOR: DataDrivenPropertyValueSpecification<string> = [
  'case',
  // Sem população o país fica cinza: é ausência de dado, não zero habitante,
  // e pintar na escala mentiria.
  ['==', ['get', 'population'], null],
  '#8a8a8a',
  [
    'step',
    ['get', 'population'],
    '#f9e3c0',
    1_000_000,
    '#f5c98b',
    10_000_000,
    '#eda85c',
    50_000_000,
    '#e08034',
    100_000_000,
    '#c25a20',
    500_000_000,
    '#8f3412',
  ],
];

/**
 * População: países pintados pelo total e cidades como círculos.
 *
 * As duas leituras convivem de propósito — de longe se lê o país, de perto as
 * cidades aparecem. Entram abaixo dos rótulos do mapa base, como as demais
 * camadas de área.
 *
 * Os círculos não levam rótulo próprio: o mapa base já nomeia as cidades, e
 * uma segunda camada de nomes por cima imprimia "São Paulo" duas vezes lado a
 * lado. O nome exato e o número saem no clique.
 */
export function addPopulationLayers(map: MapLibreMap): void {
  const beforeId = firstSymbolLayer(map);

  map.addSource(COUNTRIES_SOURCE, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });

  map.addLayer(
    {
      id: COUNTRIES_FILL_LAYER,
      type: 'fill',
      source: COUNTRIES_SOURCE,
      layout: { visibility: 'none' },
      paint: { 'fill-color': POPULATION_COLOR, 'fill-opacity': 0.55 },
    },
    beforeId,
  );

  map.addLayer(
    {
      id: COUNTRIES_LINE_LAYER,
      type: 'line',
      source: COUNTRIES_SOURCE,
      layout: { visibility: 'none' },
      paint: { 'line-color': '#6b3410', 'line-width': 0.6, 'line-opacity': 0.5 },
    },
    beforeId,
  );

  map.addSource(CITIES_SOURCE, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });

  map.addLayer({
    id: CITIES_CIRCLE_LAYER,
    type: 'circle',
    source: CITIES_SOURCE,
    layout: { visibility: 'none' },
    paint: {
      // Raiz da população, não a população: a área do círculo é que deve
      // ser proporcional ao número, senão uma metrópole viraria um disco
      // cobrindo o continente.
      //
      // O piso é o que faz a maioria existir na tela. Metade das cidades da
      // base tem menos de 70 mil habitantes, e só a proporção deixava cada
      // uma com 0,2 pixel de raio — matematicamente correto e visualmente
      // ausente. Com o piso, a cidade pequena vira um ponto discreto e a
      // metrópole continua dominando pela área.
      'circle-radius': [
        'interpolate',
        ['linear'],
        ['zoom'],
        2,
        ['max', 1.3, ['*', 0.00134, ['sqrt', ['get', 'population']]]],
        5,
        ['max', 2, ['*', 0.003, ['sqrt', ['get', 'population']]]],
        8,
        ['max', 3.2, ['*', 0.005, ['sqrt', ['get', 'population']]]],
      ],
      'circle-color': '#fde68a',
      // Mais transparente que antes: são 7332 pontos, e no zoom baixo eles se
      // acumulam — opaco demais, as regiões densas viravam mancha chapada.
      'circle-opacity': 0.62,
      'circle-stroke-width': 0.6,
      'circle-stroke-color': '#7c2d12',
    },
  });

}

export function setPlacesColor(map: MapLibreMap, color: string): void {
  if (map.getLayer(PLACES_CIRCLE_LAYER)) {
    map.setPaintProperty(PLACES_CIRCLE_LAYER, 'circle-color', color);
  }
}

export function setLayerVisibility(
  map: MapLibreMap,
  layerIds: string[],
  visible: boolean,
): void {
  for (const id of layerIds) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    }
  }
}

export function addDistributionLayers(map: MapLibreMap): void {
  map.addSource(DISTRIBUTION_POINTS_SOURCE, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });

  map.addLayer({
    id: DISTRIBUTION_POINTS_LAYER,
    type: 'circle',
    source: DISTRIBUTION_POINTS_SOURCE,
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 3, 6, 7],
      'circle-color': '#E88D36',
      'circle-opacity': 0.75,
      'circle-stroke-width': 1,
      'circle-stroke-color': '#F5F0E6',
    },
  });
}
