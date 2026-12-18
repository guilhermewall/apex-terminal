import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

/** Credenciais nunca vão para o log. */
export const LOG_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["set-cookie"]',
  'res.headers["set-cookie"]',
  'req.headers["x-apex-bff-secret"]',
  // O ticket do stream SSE vem na query (o EventSource não manda header): vale como credencial.
  'req.query.ticket',
];

const TICKET_PARAM = /([?&]ticket=)[^&#]*/g;

/** Troca o valor de `ticket` na query por `[REDACTED]`; o resto da URL fica como está. */
export function redactUrl(url: string): string {
  return url.replace(TICKET_PARAM, '$1[REDACTED]');
}

/** Serializer de `req` do pino-http: recebe o request já serializado e esconde o ticket na URL. */
export function serializeRequest<T extends { url?: unknown }>(req: T): T {
  return typeof req.url === 'string' ? { ...req, url: redactUrl(req.url) } : req;
}

const SAFE_REQUEST_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Id de correlação: aceita o `x-request-id` do cliente só se for seguro (evita log injection
 * e eco de lixo no header de resposta); senão gera um UUID.
 */
export function resolveRequestId(req: IncomingMessage, res: ServerResponse): string {
  const header = req.headers['x-request-id'];
  const candidate = Array.isArray(header) ? header[0] : header;
  const id = candidate && SAFE_REQUEST_ID.test(candidate) ? candidate : randomUUID();
  res.setHeader('x-request-id', id);
  return id;
}
