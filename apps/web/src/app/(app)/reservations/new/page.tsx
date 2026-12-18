import type { Metadata } from 'next';
import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { getShellUser } from '@/lib/auth/current-user';
import { requireRole } from '@/lib/auth/require-role';
import { saoPauloToday } from '@/lib/format/datetime';
import { fetchDaySlots, fetchResources, resolveNewReservation } from '@/lib/reservations/new-data';
import {
  NEW_RESERVATION_PATH,
  parseNewParams,
  sortResources,
} from '@/lib/reservations/new-reservation';
import { resolveResourcePhoto } from '@/lib/resources/photo';
import { NewReservationForm } from './new-reservation-form';

export const metadata: Metadata = { title: 'Nova reserva' };

/**
 * Nova reserva (NewReservation.dc.html no desktop, MobileNew.dc.html no celular). Só AGENT e ADMIN:
 * o VIEWER que força a URL vai para a página 403.
 *
 * Server Component: lê recursos e os horários do dia na API (leituras públicas, sem token, no
 * cache compartilhado com as tags `resources` e `slots`), resolve as fotos no servidor e decide o
 * ponto de partida (`?slotId=`, `?date=`, `?resourceId=`). A chave de idempotência nasce aqui, uma
 * por montagem do formulário. Daí em diante a tela não navega: trocar recurso, horário, dia ou
 * etapa do celular é estado do client (a URL acompanha por `history`), e o envio é uma Server
 * Action. Assim a tela não passa pelas transições RSC que travavam a listagem no build de produção
 * (ver reservations/page.tsx).
 */
export default async function NewReservationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireRole(['ADMIN', 'AGENT'], NEW_RESERVATION_PATH);
  const now = new Date();
  const params = parseNewParams(await searchParams);
  const start = await resolveNewReservation(params, now);
  const [shellUser, resources, day] = await Promise.all([
    getShellUser(),
    fetchResources(),
    // Horários fora não derrubam a tela: o bloco "Horário" oferece tentar de novo.
    fetchDaySlots(start.date, now).catch((error: unknown) => {
      unstable_rethrow(error);
      return null;
    }),
  ]);
  const user = shellUser ?? { name: session.name ?? 'Sua conta', role: session.role };
  const options = sortResources(resources).map((resource) => ({
    resource,
    photo: resolveResourcePhoto(resource, 'cover'),
  }));

  return (
    <div className="flex flex-1 flex-col leading-[normal] md:mx-auto md:w-full md:max-w-[1240px] md:gap-6 md:px-12 md:py-10">
      {/* Desktop (NewReservation.dc.html:44-47): "‹ Reservas" e o título */}
      <header className="hidden flex-col gap-2 md:flex">
        <Link
          href="/reservations"
          className="inline-flex min-h-8 items-center gap-1.5 self-start text-sm text-ink-secondary no-underline hover:text-navy-hover"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M15 6l-6 6 6 6" />
          </svg>
          Reservas
        </Link>
        <h1 className="m-0 text-[34px] font-semibold tracking-[-0.025em]">Nova reserva</h1>
      </header>
      <NewReservationForm
        initialKey={crypto.randomUUID()}
        today={saoPauloToday(now)}
        date={start.date}
        resources={options}
        day={day}
        user={user}
        {...(start.resourceId && { initialResourceId: start.resourceId })}
        {...(start.slotId && { initialSlotId: start.slotId })}
        {...(start.notice && { notice: start.notice })}
        {...(params.step && { initialStep: params.step })}
      />
    </div>
  );
}
