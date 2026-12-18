import { z } from 'zod';
import { ErrorCode } from './error-codes';

/**
 * Envelope único de erro da API (o que o filtro global devolve): `code` é sempre do catálogo.
 * Exceção: o 503 de `GET /health` devolve o corpo da sonda (`{ status, db }`), não este envelope.
 */
export const errorResponseSchema = z.object({
  statusCode: z.number(),
  code: z.enum(ErrorCode),
  message: z.string(),
  fields: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;

export const paginationQuery = z.object({
  page: z.coerce
    .number({ error: 'A página precisa ser um número.' })
    .int({ error: 'A página precisa ser um número inteiro.' })
    .min(1, { error: 'A página mínima é 1.' })
    .default(1),
  pageSize: z.coerce
    .number({ error: 'O tamanho da página precisa ser um número.' })
    .int({ error: 'O tamanho da página precisa ser um número inteiro.' })
    .min(1, { error: 'O tamanho da página mínimo é 1.' })
    .max(50, { error: 'O tamanho da página máximo é 50.' })
    .default(10),
});
export type PaginationQuery = z.infer<typeof paginationQuery>;

export const paginationMeta = z.object({
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  totalPages: z.number(),
});
export type PaginationMeta = z.infer<typeof paginationMeta>;

export const paginated = <T extends z.ZodType>(itemSchema: T) =>
  z.object({
    data: z.array(itemSchema),
    meta: paginationMeta,
  });

/** true se AAAA-MM-DD existe no calendário (rejeita 2026-02-30, 2027-02-29, mês 13). */
function isRealCalendarDate(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * Anos aceitos num dia (`localDate`). Fora disso não há agenda real, e os extremos quebravam o
 * banco: o dia seguinte de 9999-12-31 (fim da janela do dia em São Paulo) estoura o timestamp do
 * Postgres e virava 500. Os parsers do web usam o mesmo `localDate`, então caem no padrão.
 */
export const LOCAL_DATE_YEARS = { min: 2000, max: 2099 } as const;

/** true se o ano de AAAA-MM-DD está em LOCAL_DATE_YEARS. */
export function isSupportedYear(value: string): boolean {
  const year = Number(value.slice(0, 4));
  return year >= LOCAL_DATE_YEARS.min && year <= LOCAL_DATE_YEARS.max;
}

/**
 * Dia no formato YYYY-MM-DD, interpretado em America/Sao_Paulo. Recusa datas inexistentes e anos
 * fora de LOCAL_DATE_YEARS.
 */
export const localDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Use a data no formato AAAA-MM-DD.' })
  .refine(isRealCalendarDate, { error: 'Informe uma data válida.', abort: true })
  .refine(isSupportedYear, {
    error: `Informe uma data entre ${LOCAL_DATE_YEARS.min} e ${LOCAL_DATE_YEARS.max}.`,
  });
export type LocalDate = z.infer<typeof localDate>;

export const uuid = z.uuid({ error: 'Identificador inválido.' });

/** Data e hora ISO 8601 em UTC. */
export const isoDateTime = z.iso.datetime({ error: 'Data e hora inválidas.' });
