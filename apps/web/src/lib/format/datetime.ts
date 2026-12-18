import type { LocalDate } from '@apex/contracts';

/** Tudo na interface é exibido em São Paulo; o fuso da máquina nunca entra na conta. */
export const TIME_ZONE = 'America/Sao_Paulo';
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
const weekdayLongFormat = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, weekday: 'long' });
const dayMonthYearFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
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

/**
 * Dia civil (AAAA-MM-DD) → instante ao meio-dia de São Paulo (UTC−3, sem horário de verão desde
 * 2019): longe da meia-noite, o dia formatado em São Paulo é sempre o próprio.
 */
export const noonInSaoPaulo = (date: LocalDate): Date => new Date(`${date}T15:00:00.000Z`);

/**
 * HH:MM do dia `date` em São Paulo → instante ISO (UTC), a partir de `noonInSaoPaulo` e do mesmo
 * offset dele (UTC−3): aritmética em milissegundos, sem o fuso da máquina. "23:59" de 17/12 vira
 * 02:59Z de 18/12. Só para HH:MM já validado (00:00 a 23:59).
 */
export function saoPauloInstant(date: LocalDate, time: string): string {
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  const fromNoon = (hours - 12) * 60 + minutes;
  return new Date(noonInSaoPaulo(date).getTime() + fromNoon * 60_000).toISOString();
}

/** "17 dez": dia e mês abreviado sem ponto nem "de", a partir de um instante já formatado. */
export function formatShortDay(date: Date): string {
  return dayPartsFormat.format(date).replace('.', '').replace(' de ', ' ');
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

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase(LOCALE) + text.slice(1);
/** "quarta-feira" → "quarta"; "sábado" fica. */
const weekdayName = (iso: string | Date) =>
  weekdayLongFormat.format(toDate(iso)).replace('-feira', '');

/** "Quarta, 17 de dezembro de 2026" (data do cartão do Detalhe, Detail.dc.html:53) */
export function formatDateFull(iso: string): string {
  return `${capitalize(weekdayName(iso))}, ${dayMonthYearFormat.format(toDate(iso))}`;
}

/** "Qua, 17 dez" (canhoto do Detalhe no celular, MobileDetail.dc.html:47) */
export function formatDayCompact(iso: string): string {
  return `${capitalize(weekdayName(iso).slice(0, 3))}, ${formatDayShort(iso)}`;
}

/** "16 dez às 18:02" (linha do tempo do Detalhe) */
export function formatHistoryWhen(iso: string): string {
  return `${formatDayShort(iso)} às ${formatTime(iso)}`;
}

/** "17 dez, 22:30" */
export function formatDateTime(iso: string): string {
  return `${formatDayShort(iso)}, ${formatTime(iso)}`;
}

/** Dia civil de São Paulo (AAAA-MM-DD) de um instante. */
export function toLocalDate(iso: string): LocalDate {
  return localDateFormat.format(toDate(iso)) as LocalDate;
}

const DAY_MS = 86_400_000;
/** Dias de calendário entre dois AAAA-MM-DD (aritmética de calendário puro, sem fuso). */
const calendarDayDiff = (from: LocalDate, to: LocalDate): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/**
 * Minutos entre 00:00 de `date` em São Paulo e o instante `iso`, lidos do relógio de parede de São
 * Paulo (dia e hora formatados no fuso), não de um offset fixo. Passa de 1440 quando o instante cai
 * no dia seguinte (um slot que termina 00:30 do dia 18 visto no dia 17 dá 1470) e fica negativo no
 * dia anterior. Base do eixo 06–24 do mapa de slots.
 */
export function minutesFromDayStart(iso: string, date: LocalDate): number {
  const [hours, minutes] = formatTime(iso).split(':').map(Number) as [number, number];
  return calendarDayDiff(date, toLocalDate(iso)) * 1440 + hours * 60 + minutes;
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
