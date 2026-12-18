import { z } from 'zod';

const CPF_MESSAGE = 'Informe o CPF completo (11 dígitos) ou o número do passaporte.';
const PASSPORT = /^[A-Z0-9]{6,9}$/i;

/** Valida CPF pelos dois dígitos verificadores; recusa sequências repetidas. */
export function isValidCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits)) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;
  const check = (length: number): number => {
    let sum = 0;
    for (let i = 0; i < length; i++) sum += Number(digits[i]) * (length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10]);
}

export interface ParsedDocument {
  kind: 'CPF' | 'PASSPORT';
  /** CPF: 11 dígitos sem pontuação. Passaporte: maiúsculas. */
  value: string;
}

/**
 * Única fonte de verdade para classificar e normalizar um documento (API e domínio).
 * Entrada só com dígitos e pontuação de CPF e 11 dígitos: CPF (validado). Qualquer outra
 * entrada, inclusive só dígitos com outro tamanho (ex.: 123456789), é tentada como passaporte.
 */
export function parseDocument(raw: string): ParsedDocument | null {
  const trimmed = raw.trim();
  if (/^[\d.-]+$/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length === 11) return isValidCpf(digits) ? { kind: 'CPF', value: digits } : null;
  }
  if (PASSPORT.test(trimmed)) return { kind: 'PASSPORT', value: trimmed.toUpperCase() };
  return null;
}

/** E-mail de qualquer entrada (login, passageiro). 254 é o máximo de um endereço (RFC 5321). */
export const emailSchema = z
  .email({ error: 'Informe um e-mail válido.' })
  .max(254, { error: 'O e-mail pode ter no máximo 254 caracteres.' });

export const passengerInput = z.object({
  fullName: z
    .string({ error: 'Informe o nome completo.' })
    .trim()
    .min(2, { error: 'O nome precisa ter ao menos 2 caracteres.' })
    .max(120, { error: 'O nome pode ter no máximo 120 caracteres.' }),
  document: z
    .string({ error: CPF_MESSAGE })
    .refine((v) => parseDocument(v) !== null, { error: CPF_MESSAGE }),
  email: emailSchema,
  aircraftRegistration: z
    .string()
    .regex(/^[A-Z]{2}-[A-Z0-9]{3,4}$/i, {
      error: 'Matrícula inválida. Use o formato PR-ABC ou PR-ABCD.',
    })
    .optional(),
});
export type PassengerInput = z.infer<typeof passengerInput>;
