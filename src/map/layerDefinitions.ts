export type LayerId =
  | 'animals'
  | 'industries'
  | 'protected'
  | 'vegetation'
  | 'climate-type'
  | 'climate'
  | 'plates'
  | 'population';

export interface LayerDefinition {
  id: LayerId;
  label: string;
  /** Explica o que a camada mostra e de onde vem o dado. */
  description: string;
  source: string;
  /** Cor dos pontos e do destaque no seletor. */
  color: string;
  /**
   * Zoom mínimo para consultar. Camadas do Overpass precisam de recorte
   * pequeno: pedir o mundo inteiro daria timeout e milhões de elementos.
   */
  minZoom?: number;
}

export const LAYERS: LayerDefinition[] = [
  {
    id: 'animals',
    label: 'Animais',
    description: 'Espécies e sua distribuição real de ocorrências.',
    source: 'GBIF, Wikipédia e IUCN',
    color: '#7b9d54',
  },
  {
    id: 'vegetation',
    label: 'Vegetação',
    description: 'Tipo de vegetação de cada região. Clique para o nome.',
    source: 'Ecorregiões RESOLVE 2017 (Dinerstein et al.)',
    color: '#4d7c0f',
    // Bem menor que o das camadas do Overpass: aqui são 847 polígonos no
    // mundo todo, e o servidor generaliza a geometria conforme a área. Só o
    // planeta inteiro de uma vez é que não cabe numa resposta.
    minZoom: 3,
  },
  {
    id: 'climate-type',
    label: 'Tipos de clima',
    description:
      'O padrão de 30 anos: equatorial, semiárido, subtropical. Clique para o nome.',
    source: 'Köppen-Geiger, Beck et al. 2023',
    color: '#0078ff',
  },
  {
    id: 'climate',
    label: 'Tempo agora',
    description: 'Clique em qualquer ponto do globo para ver o tempo agora.',
    source: 'Open-Meteo',
    color: '#2563eb',
  },
  {
    id: 'population',
    label: 'População',
    description:
      'Países pelo total de habitantes e cidades pelo tamanho. Clique para o número.',
    source: 'Banco Mundial e Natural Earth',
    color: '#e08034',
  },
  {
    id: 'plates',
    label: 'Placas tectônicas',
    description:
      'Onde as placas se encontram, e se ali elas colidem, se afastam ou deslizam.',
    source: 'Modelo PB2002 (Bird, 2003)',
    color: '#e2492e',
  },
  // As duas do Overpass ficam por último: são as únicas que exigem zoom alto
  // e que fazem esperar de 7 a 60 segundos, então não devem ser as primeiras
  // que alguém encontra ao abrir a lista.
  {
    id: 'industries',
    label: 'Indústrias',
    description: 'Fábricas, usinas e áreas de uso industrial.',
    source: 'OpenStreetMap via Overpass',
    color: '#b45309',
    minZoom: 7,
  },
  {
    id: 'protected',
    label: 'Áreas protegidas',
    description: 'Unidades de conservação, reservas e parques nacionais.',
    source: 'OpenStreetMap via Overpass',
    color: '#0f766e',
    minZoom: 7,
  },
];

export function layerById(id: LayerId): LayerDefinition {
  return LAYERS.find((layer) => layer.id === id) ?? LAYERS[0];
}
