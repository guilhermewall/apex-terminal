import 'server-only';
import { localDate, publicSlotResponse, uuid } from '@apex/contracts';
import { unstable_rethrow } from 'next/navigation';
import { publicCache } from '@/lib/api/cache-policy';
import { apiFetch } from '@/lib/api/server';
import { formatDayShort, formatTime } from '@/lib/format/datetime';

/** O canhoto por trás do card de login (Main.dc.html e MobileLogin.dc.html, tweak `origem`). */
export type LoginStub =
  | { kind: 'direct' }
  /** "Depois de entrar, você volta para {long}." Botão desktop: "Entrar e voltar para {short}". */
  | { kind: 'expired'; destination: { short: string; long: string } }
  | { kind: 'slot'; resourceName: string; people: string | null; day: string; time: string };

const BASE = 'http://apex.invalid';

/** "17 dez" de um dia local AAAA-MM-DD (meio-dia em São Paulo: sem risco de virar o dia). */
function dayLabel(value: string | null): string | null {
  const parsed = localDate.safeParse(value);
  return parsed.success ? formatDayShort(`${parsed.data}T12:00:00-03:00`) : null;
}

/** Para onde a pessoa volta depois do login, a partir do `next` (já passado por safeNext). */
export function describeDestination(next: string): { short: string; long: string } {
  const url = new URL(next, BASE);
  const day = dayLabel(url.searchParams.get('date'));
  const withDay = (label: string) => ({ short: label, long: day ? `${label} de ${day}` : label });

  if (url.pathname === '/reservations') return withDay('Reservas');
  if (url.pathname === '/reservations/new') return { short: 'Nova reserva', long: 'Nova reserva' };
  if (url.pathname.startsWith('/reservations/')) return { short: 'a reserva', long: 'a reserva' };
  if (url.pathname === '/admin/slots') return withDay('Slots');
  return { short: 'Reservas', long: 'Reservas' };
}

function partySizeLabel(value: string | null): string | null {
  if (value === null || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  if (n < 1 || n > 50) return null;
  return n === 1 ? '1 pessoa' : `${n} pessoas`;
}

/**
 * Decide o canhoto do login. A sessão expirada vem primeiro (diz o que aconteceu). Um `next` para
 * /reservations/new?slotId=… busca o slot no servidor (GET /slots/:id, público e com cache) e
 * mostra recurso, pessoas, dia e hora; slot ocupado, removido ou API fora caem no direto (a Nova
 * reserva explica o problema depois do login).
 */
export async function getLoginStub({
  next,
  expired,
}: {
  next: string;
  expired: boolean;
}): Promise<LoginStub> {
  if (expired) return { kind: 'expired', destination: describeDestination(next) };

  const url = new URL(next, BASE);
  if (url.pathname !== '/reservations/new') return { kind: 'direct' };
  const slotId = uuid.safeParse(url.searchParams.get('slotId'));
  if (!slotId.success) return { kind: 'direct' };

  try {
    const slot = await apiFetch(`/slots/${slotId.data}`, {
      schema: publicSlotResponse,
      ...publicCache(['slots']),
    });
    if (!slot.available) return { kind: 'direct' };
    return {
      kind: 'slot',
      resourceName: slot.resource.name,
      people:
        slot.resource.capacity === null ? null : partySizeLabel(url.searchParams.get('partySize')),
      day: formatDayShort(slot.startsAt),
      time: formatTime(slot.startsAt),
    };
  } catch (error) {
    unstable_rethrow(error);
    return { kind: 'direct' };
  }
}
