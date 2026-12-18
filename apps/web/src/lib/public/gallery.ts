import type { LocalDate, ResourceResponse } from '@apex/contracts';
import { RESOURCE_TYPE_LABEL } from '@/lib/reservations/new-reservation';

/**
 * Textos e regras de apresentação da galeria do recurso (ResourceGallery.dc.html no desktop,
 * MobileResource.dc.html no celular). Funções puras, sem servidor: os Client Components da
 * galeria também as usam.
 */

/** Um horário da galeria: o ocupado (`available: false`) aparece riscado, sem dizer de quem é. */
export type GalleryTime = {
  slotId: string;
  /** "13:00–14:00" */
  label: string;
  /** "13:00": vai no CTA ("Usar 13:00") e na nota do visitante. */
  start: string;
  available: boolean;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Fechar" e "Voltar": a Home com a busca de origem, já na seção de recursos. */
export function closeHref(date: LocalDate, people: number): string {
  const params = new URLSearchParams({ data: date, pessoas: String(people) });
  return `/?${params.toString()}#recursos`;
}

/** "Sala VIP, Terminal E, piso 2" (ResourceGallery.dc.html:23): tipo e localização. */
export function locationLine(resource: Pick<ResourceResponse, 'type' | 'location'>): string {
  return `${RESOURCE_TYPE_LABEL[resource.type]}, ${resource.location}`;
}

/** Chip do título no celular (MobileResource.dc.html:39): "Até 12"; hangar "1 aeronave". */
export function compactCapacity(
  resource: Pick<ResourceResponse, 'capacity' | 'capacityLabel'>,
): string | null {
  if (resource.capacity !== null) return `Até ${resource.capacity}`;
  return resource.capacityLabel;
}

/** Nome do diálogo e do carrossel: "Fotos da Sala VIP Aurora" (ResourceGallery.dc.html:64). */
export function photosLabel(resource: Pick<ResourceResponse, 'type' | 'name'>): string {
  return `Fotos ${resource.type === 'VIP_LOUNGE' ? 'da' : 'de'} ${resource.name}`;
}

const USAGE_NOUN: Partial<Record<ResourceResponse['type'], string>> = {
  VIP_LOUNGE: 'da sala',
  GATE: 'do gate',
  HANGAR: 'do hangar',
};

/**
 * Linha sob "Horários em 17 dez" (ResourceGallery.dc.html:51). Sala VIP com capacidade: o texto
 * literal do protótipo. Os outros tipos não têm texto no protótipo: o gate usa a mesma frase; o
 * hangar fala da capacidade em aeronaves (`capacityLabel`); serviço repete que não conta pessoas,
 * como a descrição do grupo na Home.
 */
export function usageText(
  resource: Pick<ResourceResponse, 'type' | 'capacity' | 'capacityLabel'>,
): string {
  const noun = USAGE_NOUN[resource.type];
  if (resource.capacity !== null) {
    const who = plural(resource.capacity, 'pessoa', 'pessoas');
    return `Uso exclusivo${noun ? ` ${noun}` : ''} para até ${who}, contando o passageiro.`;
  }
  if (resource.capacityLabel) {
    return `Uso exclusivo${noun ? ` ${noun}` : ''}: ${resource.capacityLabel} por vez.`;
  }
  return 'Serviço agendado por horário. Serviços não contam pessoas.';
}

/** Peça do mosaico numa grade de 4 colunas × 2 linhas. */
export type MosaicTile = { cols: 1 | 2 | 4; rows: 1 | 2 };

const BIG: MosaicTile = { cols: 2, rows: 2 };
const WIDE: MosaicTile = { cols: 2, rows: 1 };
const SMALL: MosaicTile = { cols: 1, rows: 1 };

/**
 * Mosaico do desktop (ResourceGallery.dc.html:27-34): com 5 ou mais fotos, 1 grande e 4
 * pequenas. Com menos, as peças crescem para cobrir a grade inteira, sem buraco: 4 = grande,
 * larga e 2 pequenas; 3 = grande e 2 largas; 2 = duas grandes (serviços); 1 = a grade toda.
 */
export function mosaicTiles(count: number): MosaicTile[] {
  if (count <= 0) return [];
  if (count === 1) return [{ cols: 4, rows: 2 }];
  if (count === 2) return [BIG, BIG];
  if (count === 3) return [BIG, WIDE, WIDE];
  if (count === 4) return [BIG, WIDE, SMALL, SMALL];
  return [BIG, SMALL, SMALL, SMALL, SMALL];
}

/** Quantas fotos o mosaico mostra; acima disso aparece "Ver todas as N fotos". */
export const MOSAIC_MAX = 5;

/**
 * Pontos do carrossel do celular: no máximo 5 (`shown = 5`, MobileResource.dc.html:69-70), o ativo
 * alongado. Com mais de 5 fotos, a janela de 5 pontos acompanha a foto atual (o protótipo só
 * desenha os 5 primeiros e deixa nenhum ativo da 6ª em diante).
 */
export function dotWindow(
  index: number,
  total: number,
  max = 5,
): { count: number; active: number } {
  if (total <= max) return { count: total, active: index };
  const start = Math.min(Math.max(index - Math.floor(max / 2), 0), total - max);
  return { count: max, active: index - start };
}
