/** Junta classes ignorando falsy. Sem tailwind-merge: quem chama não deve repetir a mesma propriedade. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
