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

function isCpfOrPassport(value: string): boolean {
  const trimmed = value.trim();
  // Só dígitos e pontuação de CPF: valida como CPF. Caso contrário, tenta passaporte.
  if (/^[\d.-]+$/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length === 11) return isValidCpf(digits);
  }
  return PASSPORT.test(trimmed);
}

export const passengerInput = z.object({
  fullName: z
    .string({ error: 'Informe o nome completo.' })
    .trim()
    .min(2, { error: 'O nome precisa ter ao menos 2 caracteres.' })
    .max(120, { error: 'O nome pode ter no máximo 120 caracteres.' }),
  document: z.string({ error: CPF_MESSAGE }).refine(isCpfOrPassport, { error: CPF_MESSAGE }),
  email: z.email({ error: 'Informe um e-mail válido.' }),
  aircraftRegistration: z
    .string()
    .regex(/^[A-Z]{2}-[A-Z0-9]{3,4}$/i, {
      error: 'Matrícula inválida. Use o formato PR-ABC ou PR-ABCD.',
    })
    .optional(),
});
export type PassengerInput = z.infer<typeof passengerInput>;
