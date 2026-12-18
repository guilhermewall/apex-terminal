import { NOT_FOUND, runAdminMutation } from '@/lib/admin/mutation-route';
import { checkIn, complete, confirmRequest } from '@/lib/admin/slot-mutations';

/**
 * Transições de reserva do painel do admin (Ruling R14): `confirm`, `check-in` e `complete`, numa
 * rota só com lista fechada (outro nome é 404). O corpo traz `date` e `slotId` (o painel de volta);
 * a reserva vem do caminho. O cancelamento continua no Detalhe.
 */
const TRANSITIONS = { confirm: confirmRequest, 'check-in': checkIn, complete } as const;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ reservationId: string; transition: string }> },
) {
  const { reservationId, transition } = await params;
  if (!Object.hasOwn(TRANSITIONS, transition)) return NOT_FOUND();
  return runAdminMutation(request, TRANSITIONS[transition as keyof typeof TRANSITIONS], {
    reservationId,
  });
}
