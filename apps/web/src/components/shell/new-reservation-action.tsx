import type { Role } from '@apex/contracts';
import Link from 'next/link';

/**
 * Ação do cabeçalho navy da listagem (Reservations.dc.html:59): AGENT e ADMIN veem "Nova reserva"
 * (branco, 50px, raio 14, 15px 600); o VIEWER ganha o chip "Acesso de leitura" no mesmo lugar
 * (design-tokens v3.1). A listagem (Tarefa 8) o coloca ao lado do seletor de dia.
 */
export function NewReservationAction({ role }: { role: Role }) {
  if (role === 'VIEWER') {
    return (
      <span className="rounded-button bg-white/10 px-3.5 py-2.5 text-sm/[normal] text-on-navy-subtle">
        Acesso de leitura
      </span>
    );
  }
  return (
    <Link
      href="/reservations/new"
      className="inline-flex h-[50px] items-center gap-2 rounded-[14px] bg-surface px-[22px] text-[15px] font-semibold text-navy no-underline hover:text-navy-hover"
    >
      <svg
        width="16"
        height="16"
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
  );
}
