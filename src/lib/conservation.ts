import type { ConservationStatus } from '../types/species';

export interface StatusStyle {
  code: ConservationStatus;
  label: string;
  color: string;
  textColor: string;
}

/**
 * Cores das categorias da IUCN Red List, seguindo a escala oficial
 * (verde para segura, vermelho/preto para crítica).
 */
export const CONSERVATION_STYLES: Record<ConservationStatus, StatusStyle> = {
  EX: { code: 'EX', label: 'Extinta', color: '#000000', textColor: '#ffffff' },
  EW: {
    code: 'EW',
    label: 'Extinta na natureza',
    color: '#3D1C4B',
    textColor: '#ffffff',
  },
  CR: {
    code: 'CR',
    label: 'Criticamente em perigo',
    color: '#D81E05',
    textColor: '#ffffff',
  },
  EN: {
    code: 'EN',
    label: 'Em perigo',
    color: '#FC7F3F',
    textColor: '#3E2B1F',
  },
  VU: {
    code: 'VU',
    label: 'Vulnerável',
    color: '#F9E814',
    textColor: '#3E2B1F',
  },
  NT: {
    code: 'NT',
    label: 'Quase ameaçada',
    color: '#CCE226',
    textColor: '#3E2B1F',
  },
  LC: {
    code: 'LC',
    label: 'Pouco preocupante',
    color: '#60C659',
    textColor: '#ffffff',
  },
  DD: {
    code: 'DD',
    label: 'Dados insuficientes',
    color: '#D1D1C6',
    textColor: '#3E2B1F',
  },
  NE: {
    code: 'NE',
    label: 'Não avaliada',
    color: '#FFFFFF',
    textColor: '#3E2B1F',
  },
};

/** Ordem da legenda: da categoria mais crítica para a menos. */
export const LEGEND_ORDER: ConservationStatus[] = [
  'EX',
  'EW',
  'CR',
  'EN',
  'VU',
  'NT',
  'LC',
  'DD',
  'NE',
];

export function statusStyle(status: ConservationStatus): StatusStyle {
  return CONSERVATION_STYLES[status] ?? CONSERVATION_STYLES.NE;
}
