import type { SessionUser } from '@/lib/auth/session';
import { NEW_RESERVATION_PATH } from '@/lib/reservations/new-reservation';

/**
 * Destino do "Reservar" de um horário (spec 9): visitante anônimo não é VIEWER. Sem sessão válida
 * vai ao login e volta para a Nova reserva (`next`); AGENT e ADMIN vão direto; VIEWER só lê, então
 * o horário não é link (`null`). `people` é null em serviço e hangar, que não têm partySize.
 */
export function bookingHref(
  slotId: string,
  people: number | null,
  user: SessionUser | null,
): string | null {
  if (user?.role === 'VIEWER') return null;
  const params = new URLSearchParams({ slotId });
  if (people !== null) params.set('partySize', String(people));
  const target = `${NEW_RESERVATION_PATH}?${params.toString()}`;
  return user ? target : `/login?next=${encodeURIComponent(target)}`;
}
