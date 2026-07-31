export type ConservationStatus =
  | 'NE'
  | 'DD'
  | 'LC'
  | 'NT'
  | 'VU'
  | 'EN'
  | 'CR'
  | 'EW'
  | 'EX';

export interface GeoPoint {
  lat: number;
  lng: number;
  year?: number;
}

export interface Distribution {
  bounds?: {
    southWest: GeoPoint;
    northEast: GeoPoint;
  };
  centroid?: GeoPoint;
  points: GeoPoint[];
  occurrenceCount: number;
}

export interface Taxonomy {
  kingdom?: string;
  phylum?: string;
  class?: string;
  order?: string;
  family?: string;
  genus?: string;
}

export interface SourceRef {
  name: string;
  url: string;
}

export interface Species {
  slug: string;
  commonName: string;
  scientificName: string;
  gbifKey?: number;
  taxonomy: Taxonomy;
  conservationStatus: ConservationStatus;
  summary?: string;
  description?: string;
  imageUrl?: string;
  images: string[];
  distribution: Distribution;
  sources: SourceRef[];
  audioUrl?: string;
}

export interface SpeciesFeatureProperties {
  slug: string;
  commonName: string;
  scientificName: string;
  imageUrl: string | null;
  conservationStatus: ConservationStatus;
}

export interface PaginatedSpecies {
  items: Species[];
  total: number;
  limit: number;
  offset: number;
}
