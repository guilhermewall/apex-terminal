import type { LocalDate } from '@apex/contracts';

/** Tudo na interface é exibido em São Paulo; o fuso da máquina nunca entra na conta. */
const TIME_ZONE = 'America/Sao_Paulo';
const LOCALE = 'pt-BR';

const timeFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const dayPartsFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'short',
});
const dayLongFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
// en-CA formata como AAAA-MM-DD, o formato de LocalDate.
const localDateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const toDate = (value: string | Date): Date => (value instanceof Date ? value : new Date(value));

/** "15:00" */
export function formatTime(iso: string): string {
  return timeFormat.format(toDate(iso));
}

/** "17 dez" */
export function formatDayShort(iso: string): string {
  const parts = dayPartsFormat.formatToParts(toDate(iso));
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  const month = (parts.find((p) => p.type === 'month')?.value ?? '').replace('.', '');
  return `${day} ${month}`;
}

/** "quinta-feira, 17 de dezembro" */
export function formatDayLong(iso: string): string {
  return dayLongFormat.format(toDate(iso));
}

/** "17 dez, 22:30" */
export function formatDateTime(iso: string): string {
  return `${formatDayShort(iso)}, ${formatTime(iso)}`;
}

/** Dia civil de São Paulo (AAAA-MM-DD) de um instante. */
export function toLocalDate(iso: string): LocalDate {
  return localDateFormat.format(toDate(iso)) as LocalDate;
}

/** "Hoje" para o filtro de data: o dia local de São Paulo, não o UTC da máquina. */
export function saoPauloToday(now: Date): LocalDate {
  return localDateFormat.format(now) as LocalDate;
}

/** "3 h 20 min", "40 min", "3 h" ou "menos de 1 min". Trunca para baixo. */
export function formatRemaining(ms: number): string {
  const totalMinutes = Math.floor(ms / 60_000);
  if (totalMinutes < 1) return 'menos de 1 min';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} h`;
  return `${hours} h ${minutes} min`;
}
