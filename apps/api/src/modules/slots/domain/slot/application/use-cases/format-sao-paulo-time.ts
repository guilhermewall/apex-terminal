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
