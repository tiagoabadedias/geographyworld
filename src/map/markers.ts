import { Marker, type LngLat, type Map as MapLibreMap } from 'maplibre-gl';
import { statusStyle } from '../lib/conservation';
import type {
  ConservationStatus,
  SpeciesFeatureProperties,
} from '../types/species';

const FALLBACK_EMOJI = '🐾';

/**
 * Distância angular (em graus) entre duas coordenadas sobre a esfera.
 */
function angularDistance(a: LngLat, b: LngLat): number {
  const rad = Math.PI / 180;
  const cos =
    Math.sin(a.lat * rad) * Math.sin(b.lat * rad) +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.cos((b.lng - a.lng) * rad);

  return Math.acos(Math.min(1, Math.max(-1, cos))) / rad;
}

/**
 * Tolerância do teste de ida-e-volta da projeção, em graus.
 *
 * Ponto visível volta praticamente na mesma coordenada (erro ~0); ponto do
 * outro lado volta dezenas de graus longe. Meio grau separa os dois casos
 * com folga sobrando.
 */
const ROUND_TRIP_TOLERANCE = 0.5;

function buildMarkerElement(
  properties: SpeciesFeatureProperties,
  onSelect: (slug: string) => void,
): HTMLElement {
  const style = statusStyle(properties.conservationStatus);

  const wrapper = document.createElement('button');
  wrapper.type = 'button';
  wrapper.className = 'species-marker';
  wrapper.title = `${properties.commonName} — ${style.label}`;
  wrapper.setAttribute('aria-label', properties.commonName);

  const photo = document.createElement('div');
  photo.className = 'species-marker__photo';

  if (properties.imageUrl) {
    const img = document.createElement('img');
    img.src = properties.imageUrl;
    img.alt = properties.commonName;
    img.loading = 'lazy';
    // Wikimedia às vezes devolve 404 em thumbs antigas: cai para o emoji
    // em vez de deixar um quadrado quebrado sobre o globo.
    img.addEventListener('error', () => {
      photo.textContent = FALLBACK_EMOJI;
    });
    photo.appendChild(img);
  } else {
    photo.textContent = FALLBACK_EMOJI;
  }

  const badge = document.createElement('span');
  badge.className = 'species-marker__badge';
  badge.textContent = style.code;
  badge.style.backgroundColor = style.color;
  badge.style.color = style.textColor;

  wrapper.append(photo, badge);
  wrapper.addEventListener('click', (event) => {
    event.stopPropagation();
    onSelect(properties.slug);
  });

  return wrapper;
}

/**
 * Mantém um pool de marcadores DOM sincronizado com o clustering do mapa.
 *
 * O MapLibre decide o que fica agrupado; perguntamos quais pontos ficaram
 * soltos e criamos elementos só para esses. O pool evita reconstruir nós a
 * cada atualização.
 *
 * A consulta é `querySourceFeatures`, não `queryRenderedFeatures`. A camada
 * âncora é invisível (raio 1, opacidade 0), e a consulta por features
 * *renderizadas* depende de geometria efetivamente pintada — sob projeção de
 * globo ela devolvia 1 de 18 espécies presentes, e os animais sumiam ao
 * girar o planeta. `querySourceFeatures` lê os dados dos tiles carregados,
 * independente do que foi desenhado.
 */
export class SpeciesMarkerPool {
  private readonly map: MapLibreMap;
  private readonly sourceId: string;
  private readonly onSelect: (slug: string) => void;
  private readonly cache = new Map<string, Marker>();
  private visible = new Map<string, Marker>();
  private hidden = false;

  constructor(
    map: MapLibreMap,
    sourceId: string,
    onSelect: (slug: string) => void,
  ) {
    this.map = map;
    this.sourceId = sourceId;
    this.onSelect = onSelect;
  }

  sync(): void {
    if (!this.map.getSource(this.sourceId)) {
      return;
    }

    const features = this.map.querySourceFeatures(this.sourceId);
    const next = new Map<string, Marker>();

    for (const feature of features) {
      // Clusters são desenhados pela camada de círculos, não por marcador.
      if (feature.properties?.point_count) {
        continue;
      }

      if (feature.geometry.type !== 'Point') {
        continue;
      }

      const properties = feature.properties as unknown as {
        slug?: string;
        commonName: string;
        scientificName: string;
        imageUrl: string | null;
        conservationStatus: ConservationStatus;
      };

      if (!properties?.slug) {
        continue;
      }

      const slug = properties.slug;

      // A mesma espécie aparece em tiles vizinhos; o primeiro registro vence.
      if (next.has(slug)) {
        continue;
      }

      const [lng, lat] = feature.geometry.coordinates as [number, number];

      let marker = this.cache.get(slug);

      if (!marker) {
        marker = new Marker({
          element: buildMarkerElement(
            properties as SpeciesFeatureProperties,
            this.onSelect,
          ),
          // Padrão do MapLibre é 0.2: o marcador do outro lado do planeta
          // fica esmaecido, mas continua visível e clicável. Zerar faz ele
          // sumir de fato quando o globo o esconde.
          opacityWhenCovered: '0',
        }).setLngLat([lng, lat]);
        this.cache.set(slug, marker);
      } else {
        marker.setLngLat([lng, lat]);
      }

      if (!this.visible.has(slug)) {
        marker.addTo(this.map);
      }

      marker.getElement().style.display = this.hidden ? 'none' : '';

      next.set(slug, marker);
    }

    // Remove do mapa quem saiu de vista, mas mantém no cache: reentrar na
    // viewport não deve custar reconstruir o elemento.
    for (const [slug, marker] of this.visible) {
      if (!next.has(slug)) {
        marker.remove();
      }
    }

    this.visible = next;
    this.updateOcclusion();
  }

  /**
   * Esconde os marcadores que estão do outro lado do planeta.
   *
   * `opacityWhenCovered` sozinho não resolve: ele só apaga o que fica atrás
   * da superfície, e pontos além do horizonte são projetados *fora* da
   * silhueta do globo — apareciam boiando no espaço preto ao lado da Terra.
   *
   * O MapLibre tem `transform.isLocationOccluded`, mas `transform` não
   * sobrevive à minificação do bundle. A alternativa é projetar a
   * coordenada para a tela e desprojetar de volta: no hemisfério visível o
   * ponto retorna onde estava; no hemisfério oculto ele cai em outro lugar,
   * porque aquele pixel pertence à face da frente do globo.
   *
   * Um limiar fixo de ângulo não serve aqui — o horizonte encolhe conforme
   * a câmera se aproxima (a ~65° no zoom 2.3, não 90°), e o teste de
   * ida-e-volta se ajusta a isso sozinho.
   *
   * Roda a cada quadro do movimento, então evita tocar no DOM quando o
   * estado do marcador não mudou.
   */
  updateOcclusion(): void {
    for (const marker of this.visible.values()) {
      const element = marker.getElement();
      const lngLat = marker.getLngLat();
      const roundTrip = this.map.unproject(this.map.project(lngLat));
      const occluded =
        angularDistance(lngLat, roundTrip) > ROUND_TRIP_TOLERANCE;
      const next = occluded ? 'hidden' : 'visible';

      if (element.style.visibility !== next) {
        element.style.visibility = next;
      }
    }
  }

  /**
   * Liga/desliga os marcadores em bloco, para quando outra camada temática
   * assume o globo. Sem isso as fotos dos animais ficariam por cima dos
   * pontos de indústria.
   */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;

    for (const marker of this.visible.values()) {
      marker.getElement().style.display = hidden ? 'none' : '';
    }
  }

  destroy(): void {
    for (const marker of this.cache.values()) {
      marker.remove();
    }
    this.cache.clear();
    this.visible.clear();
  }
}
