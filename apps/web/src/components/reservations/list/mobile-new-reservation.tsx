import type { Role } from '@apex/contracts';
import Link from 'next/link';

/**
 * "Nova reserva" fixo no rodapé do celular (MobileList.dc.html:53-55): botão navy 54px, raio 16,
 * sobre um véu que esmaece a lista. O VIEWER só lê: não ganha o botão.
 */
export function MobileNewReservation({ role }: { role: Role }) {
  if (role === 'VIEWER') return null;
  return (
    <div className="mobile-cta-veil fixed inset-x-0 bottom-0 z-10 px-4 pt-4 pb-[22px] md:hidden">
      <Link
        href="/reservations/new"
        className="flex h-[54px] items-center justify-center gap-2 rounded-card bg-navy font-semibold text-white no-underline shadow-mobile-cta hover:bg-navy-hover hover:text-white"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
        Nova reserva
      </Link>
    </div>
  );
}
