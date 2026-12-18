/**
 * São Paulo fica fixo em UTC−3: o Brasil não tem horário de verão desde 2019,
 * então o offset constante é seguro e evita depender de Intl para fronteiras.
 */
const SAO_PAULO_OFFSET_HOURS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Intervalo UTC semiaberto [start, end) do dia civil `YYYY-MM-DD` em America/Sao_Paulo.
 *
 * Lança em data malformada ou inexistente (ex.: 2026-02-30): a entrada já é validada por
 * Zod na borda HTTP, então chegar aqui com lixo é erro de programação, não de domínio.
 */
export function saoPauloDayRange(date: string): { start: Date; end: Date } {
  const match = DATE_PATTERN.exec(date);
  if (!match) throw new Error(`Data inválida (esperado YYYY-MM-DD): "${date}"`);
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];

  const startMs = Date.UTC(year, month - 1, day, SAO_PAULO_OFFSET_HOURS);
  const check = new Date(startMs - SAO_PAULO_OFFSET_HOURS * 60 * 60 * 1000);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Data inexistente: "${date}"`);
  }

  return { start: new Date(startMs), end: new Date(startMs + DAY_MS) };
}

/** Dia civil (`YYYY-MM-DD`) de Brasília em que cai o instante `at`. */
export function saoPauloDateOf(at: Date): string {
  return new Date(at.getTime() - SAO_PAULO_OFFSET_HOURS * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

/** Soma `days` (pode ser negativo) a uma data `YYYY-MM-DD`; o calendário cuida de mês e ano. */
export function addDays(date: string, days: number): string {
  const { start } = saoPauloDayRange(date);
  return saoPauloDateOf(new Date(start.getTime() + days * DAY_MS));
}

/** Instante UTC de `hour:minute` (horário de Brasília) no dia `date` (`YYYY-MM-DD`). */
export function saoPauloInstant(date: string, hour: number, minute = 0): Date {
  const { start } = saoPauloDayRange(date);
  return new Date(start.getTime() + (hour * 60 + minute) * 60 * 1000);
}
