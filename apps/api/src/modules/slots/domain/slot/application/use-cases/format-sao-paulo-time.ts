const formatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** HH:mm no fuso de São Paulo. Fica aqui por ser regra de apresentação de mensagens de domínio. */
export function formatSaoPauloTime(date: Date): string {
  return formatter.format(date);
}

const dayMonthFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
});

/** dd/MM no fuso de São Paulo. */
export function formatSaoPauloDayMonth(date: Date): string {
  return dayMonthFormatter.format(date);
}
