import { z } from 'zod';

export const errorResponseSchema = z.object({
  statusCode: z.number(),
  code: z.string(),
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

/** Dia no formato YYYY-MM-DD, interpretado em America/Sao_Paulo. */
export const localDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Use a data no formato AAAA-MM-DD.' });
export type LocalDate = z.infer<typeof localDate>;

export const uuid = z.uuid({ error: 'Identificador inválido.' });

/** Data e hora ISO 8601 em UTC. */
export const isoDateTime = z.iso.datetime({ error: 'Data e hora inválidas.' });
