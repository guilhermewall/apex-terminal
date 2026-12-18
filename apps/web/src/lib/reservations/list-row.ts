import type {
  LocalDate,
  ReservationResponse,
  ReservationStatus,
  ResourceType,
} from '@apex/contracts';
import { formatTime } from '@/lib/format/datetime';

/** O que a tabela (desktop) e o cartão (celular) da listagem mostram de uma reserva. */
export type ListRow = {
  id: string;
  href: string;
  code: string;
  start: string;
  end: string;
  resourceName: string;
  resourceType: ResourceType;
  /** "Sala VIP, até 12", "Hangar, 1 aeronave", "Combustível" (Reservations.dc.html, DATA.type). */
  typeLine: string;
  passengerName: string;
  registration: string | null;
  /** Coluna Pessoas: o número, ou "—" para hangar e serviço (sem capacidade). */
  people: string;
  /** Linha do cartão do celular: "Helena Prado, 5 pessoas" / "…, PS-RTV" / só o nome. */
  mobileLine: string;
  status: ReservationStatus;
  /** Nome acessível do link: contém o código visível e diz qual reserva abre. */
  linkLabel: string;
};

const TYPE_LABELS: Record<ResourceType, string> = {
  VIP_LOUNGE: 'Sala VIP',
  GATE: 'Gate',
  HANGAR: 'Hangar',
  FUEL: 'Combustível',
  CATERING: 'Catering',
  HANDLING: 'Handling',
};

const pessoas = (n: number) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;

export function toListRow(r: ReservationResponse): ListRow {
  const { resource, passenger } = r;
  const label = TYPE_LABELS[resource.type];
  const typeLine =
    resource.capacity !== null
      ? `${label}, até ${resource.capacity}`
      : resource.capacityLabel
        ? `${label}, ${resource.capacityLabel}`
        : label;
  const start = formatTime(r.slot.startsAt);
  const registration = passenger.aircraftRegistration;
  const mobileLine =
    r.partySize !== null
      ? `${passenger.fullName}, ${pessoas(r.partySize)}`
      : resource.type === 'HANGAR' && registration
        ? `${passenger.fullName}, ${registration}`
        : passenger.fullName;
  return {
    id: r.id,
    href: `/reservations/${encodeURIComponent(r.id)}`,
    code: r.code,
    start,
    end: formatTime(r.slot.endsAt),
    resourceName: resource.name,
    resourceType: resource.type,
    typeLine,
    passengerName: passenger.fullName,
    registration,
    people: r.partySize !== null ? String(r.partySize) : '—',
    mobileLine,
    status: r.status,
    linkLabel: `${r.code}, ${resource.name} às ${start}, ${passenger.fullName}`,
  };
}

// Dia civil (AAAA-MM-DD) → instante ao meio-dia de São Paulo (UTC−3, sem horário de verão desde
// 2019): longe da meia-noite, o dia formatado em São Paulo é sempre o próprio.
const noonInSaoPaulo = (date: LocalDate) => new Date(`${date}T15:00:00Z`);

const TZ = 'America/Sao_Paulo';
const weekdayLong = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, weekday: 'long' });
const dayMonthShort = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TZ,
  day: 'numeric',
  month: 'short',
});
const dayMonthLong = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TZ,
  day: 'numeric',
  month: 'long',
});
const dayNumber = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: 'numeric' });

/** "quinta, 17 dez": título da faixa ("Reservas de quinta, 17 dez", Reservations.dc.html:50). */
export function listDayTitle(date: LocalDate): string {
  const d = noonInSaoPaulo(date);
  const weekday = weekdayLong.format(d).replace('-feira', '');
  return `${weekday}, ${dayMonthShort.format(d).replace('.', '').replace(' de ', ' ')}`;
}

/** Botão da faixa de dias (MobileList.dc.html:32,87): "seg", "14", "seg, 14 de dezembro". */
export function dayStripLabel(date: LocalDate): { weekday: string; day: string; aria: string } {
  const d = noonInSaoPaulo(date);
  const weekday = weekdayLong.format(d).slice(0, 3);
  return { weekday, day: dayNumber.format(d), aria: `${weekday}, ${dayMonthLong.format(d)}` };
}
