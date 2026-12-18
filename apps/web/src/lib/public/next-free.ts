import { capacityText } from '@/components/reservations/capacity-chip';
import { formatDayCompact } from '@/lib/format/datetime';
import type { PublicAvailability } from './availability';

/** O que o cartão "Próximo horário livre" do hero mostra (Home.dc.html:72-84). */
export type NextFreeCardData = {
  /** Galeria do recurso no dia do horário, com o grupo da busca. */
  href: string;
  resourceName: string;
  start: string;
  end: string;
  /** "Qua, 17 dez" */
  day: string;
  /** "Até 12 pessoas", "1 aeronave" ou null (serviço não conta pessoas). */
  capacity: string | null;
  ariaLabel: string;
};

/**
 * Cartão do hero a partir do `nextFree` da busca. O recurso vem dos grupos já carregados (o
 * `nextFree` é sempre de um recurso visível). O rótulo acessível segue o do protótipo
 * ("Próximo horário livre: Sala VIP Aurora, 13:00 às 14:00, até 12 pessoas") com o dia: o próximo
 * livre pode ser de outro dia, e o aria-label substitui o texto visível do link.
 */
export function nextFreeCard(
  { groups, nextFree }: PublicAvailability,
  people: number,
): NextFreeCardData | null {
  if (!nextFree) return null;
  const resource = groups
    .flatMap((group) => group.resources)
    .find((card) => card.resource.id === nextFree.resourceId)?.resource;
  if (!resource) return null;

  const day = formatDayCompact(nextFree.startsAt);
  const capacity = capacityText(resource);
  const params = new URLSearchParams({ data: nextFree.date, pessoas: String(people) });
  const label = [
    `Próximo horário livre: ${resource.name}`,
    day.toLocaleLowerCase('pt-BR'),
    `${nextFree.time} às ${nextFree.endTime}`,
    ...(capacity ? [capacity.replace(/^Até/, 'até')] : []),
  ].join(', ');

  return {
    href: `/resources/${resource.slug}?${params.toString()}`,
    resourceName: resource.name,
    start: nextFree.time,
    end: nextFree.endTime,
    day,
    capacity,
    ariaLabel: label,
  };
}
