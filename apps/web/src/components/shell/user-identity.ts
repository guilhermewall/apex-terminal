import type { Role } from '@apex/contracts';

/** O que a UI do shell precisa saber de quem está logado (nada de token). */
export type ShellUser = { name: string; role: Role };

/** Rótulos de papel da área do usuário (Reservations.dc.html, tweak `role`). */
const ROLE_LABELS: Record<Role, string> = { AGENT: 'Agente', ADMIN: 'Admin', VIEWER: 'Leitura' };

export function roleLabel(role: Role): string {
  return ROLE_LABELS[role];
}

/** "Marina Alves" → "MA": primeira letra do primeiro e do último nome. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0]!;
  const last = words.length > 1 ? words[words.length - 1]! : '';
  return `${first.charAt(0)}${last.charAt(0)}`.toLocaleUpperCase('pt-BR');
}
