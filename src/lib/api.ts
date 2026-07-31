import type { Feature, FeatureCollection } from 'geojson';
import type { PaginatedSpecies, Species } from '../types/species';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3333/api';

async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`);

  if (!response.ok) {
    // A API manda mensagem em português no corpo; usar o texto cru do
    // status ("API respondeu 500 em /layers/places?bbox=...") não ajuda
    // ninguém na tela.
    const detail = await response
      .json()
      .then((body: { message?: string | string[] }) =>
        Array.isArray(body.message) ? body.message[0] : body.message,
      )
      .catch(() => null);

    throw new Error(detail ?? `Falha na requisição (HTTP ${response.status})`);
  }

  return (await response.json()) as T;
}

export function fetchMapFeatures(): Promise<FeatureCollection> {
  return request<FeatureCollection>('/species/geojson');
}

export function fetchSpecies(slug: string): Promise<Species> {
  return request<Species>(`/species/${slug}`);
}

export function searchSpecies(term: string): Promise<PaginatedSpecies> {
  return request<PaginatedSpecies>(
    `/species?search=${encodeURIComponent(term)}&limit=8`,
  );
}

export function listSpecies(limit = 200): Promise<PaginatedSpecies> {
  return request<PaginatedSpecies>(`/species?limit=${limit}`);
}

export interface ClimateReading {
  temperature: number | null;
  humidity: number | null;
  precipitation: number | null;
  windSpeed: number | null;
  observedAt: string | null;
}

/** Lote de pontos de uma parte do recorte, já pronto para o mapa. */
export interface PlacesChunk {
  type: 'chunk';
  features: Feature[];
  /** Quantas partes do recorte já responderam, de quantas no total. */
  tilesDone: number;
  tilesTotal: number;
  totalFound: number;
  truncated: boolean;
  failedTiles: number;
}

interface StreamError {
  type: 'error';
  message: string;
}

/**
 * Consome o fluxo de eventos da camada, chamando `onChunk` a cada lote.
 *
 * `bbox` no formato "sul,oeste,norte,leste".
 *
 * O Overpass leva de 7 a 60 segundos para um recorte inteiro. Em vez de
 * esperar tudo, o servidor manda cada pedaço assim que fica pronto e o mapa
 * vai se preenchendo.
 *
 * Usa `fetch` em vez de `EventSource` porque só assim dá para abortar a
 * consulta quando o usuário troca de camada ou move o mapa — e para ler o
 * corpo de erro quando a resposta nem chega a virar um fluxo.
 */
export async function streamPlaces(
  preset: 'industries' | 'protected',
  bbox: string,
  onChunk: (chunk: PlacesChunk) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch(
    `${BASE_URL}/layers/places/stream?preset=${preset}&bbox=${encodeURIComponent(bbox)}`,
    { signal, headers: { Accept: 'text/event-stream' } },
  );

  if (!response.ok || !response.body) {
    const detail = await response
      .json()
      .then((body: { message?: string | string[] }) =>
        Array.isArray(body.message) ? body.message[0] : body.message,
      )
      .catch(() => null);

    throw new Error(detail ?? `Falha na requisição (HTTP ${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });

      // Eventos SSE são separados por linha em branco; o último pedaço do
      // buffer pode estar cortado no meio e fica para a próxima leitura.
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        const payload = parseEvent(block);

        if (!payload) {
          continue;
        }

        if (payload.type === 'error') {
          throw new Error(payload.message);
        }

        onChunk(payload);
      }
    }
  } finally {
    // Fecha a conexão mesmo quando a leitura termina por erro ou aborto,
    // senão o navegador segura o socket até o servidor desistir.
    void reader.cancel().catch(() => undefined);
  }
}

function parseEvent(block: string): PlacesChunk | StreamError | null {
  const data = block
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .join('');

  if (!data) {
    return null;
  }

  try {
    return JSON.parse(data) as PlacesChunk | StreamError;
  } catch {
    return null;
  }
}

export interface Biome {
  name: string;
  color: string;
}

export interface VegetationCollection extends FeatureCollection {
  /** Biomas presentes no recorte, para montar a legenda. */
  biomes: Biome[];
}

/** `bbox` no formato "sul,oeste,norte,leste". */
export function fetchVegetation(bbox: string): Promise<VegetationCollection> {
  return request<VegetationCollection>(
    `/layers/vegetation?bbox=${encodeURIComponent(bbox)}`,
  );
}

export interface ClimateType {
  /** Sigla de Köppen, ex. "Af". */
  code: string;
  name: string;
  group: string;
  color: string;
}

/** Nulo em mar aberto, onde a classificação não se aplica. */
export function fetchClimateType(
  lat: number,
  lng: number,
): Promise<ClimateType | null> {
  return request<ClimateType | null>(
    `/layers/climate-type?lat=${lat}&lng=${lng}`,
  );
}

export function fetchClimateTypeLegend(): Promise<ClimateType[]> {
  return request<ClimateType[]>('/layers/climate-type/legend');
}

/** Padrão XYZ que o MapLibre expande para cada tile visível. */
export const CLIMATE_TILES_URL = `${BASE_URL}/layers/climate-type/tiles/{z}/{x}/{y}.png`;

export interface BoundaryClass {
  code: string;
  label: string;
  movement: string;
  color: string;
}

/** Limites de placas: o planeta inteiro numa resposta só. */
export function fetchPlateBoundaries(): Promise<FeatureCollection> {
  return request<FeatureCollection>('/layers/plates');
}

export function fetchPlateLegend(): Promise<BoundaryClass[]> {
  return request<BoundaryClass[]>('/layers/plates/legend');
}

export interface CityProperties {
  name: string;
  country: string | null;
  region: string | null;
  population: number;
  capital: boolean;
}

/** Cidades e países vêm separados: um é ponto, o outro é polígono. */
export function fetchCities(): Promise<FeatureCollection> {
  return request<FeatureCollection>('/layers/population/cities');
}

export function fetchCountryPopulations(): Promise<FeatureCollection> {
  return request<FeatureCollection>('/layers/population/countries');
}

export function fetchClimate(
  lat: number,
  lng: number,
): Promise<ClimateReading> {
  return request<ClimateReading>(`/layers/climate?lat=${lat}&lng=${lng}`);
}
