import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { Request } from 'express';

export const BFF_SECRET_HEADER = 'x-apex-bff-secret';
export const CLIENT_IP_HEADER = 'x-apex-client-ip';

const header = (req: Pick<Request, 'headers'>, name: string): string | undefined => {
  const value = req.headers[name];
  return typeof value === 'string' ? value : undefined;
};

function secretMatches(received: string | undefined, expected: string): boolean {
  if (!received) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  // timingSafeEqual exige o mesmo tamanho; tamanhos diferentes já são "não bate".
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * O tráfego chega do BFF (Next.js na Vercel), então `req.ip` é sempre o do servidor dele. O BFF
 * informa o IP do usuário em `x-apex-client-ip`, e só confiamos nele quando acompanhado do segredo
 * compartilhado; do contrário qualquer cliente forjaria o próprio balde. Sem segredo (ou IP
 * inválido) usa-se `req.ip`.
 */
export function resolveClientIp(req: Pick<Request, 'headers' | 'ip'>, bffSecret: string): string {
  const clientIp = header(req, CLIENT_IP_HEADER);
  if (
    clientIp &&
    isIP(clientIp) !== 0 &&
    secretMatches(header(req, BFF_SECRET_HEADER), bffSecret)
  ) {
    return clientIp;
  }
  return req.ip ?? 'unknown';
}
