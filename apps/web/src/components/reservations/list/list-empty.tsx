import Link from 'next/link';
import { type ListState, listHref } from '@/lib/reservations/list-query';
import { STATUS_META } from '@/lib/reservations/status';

/**
 * Lista vazia. O protótipo não desenha este estado; segue a linguagem dele: ícone de calendário
 * do menu em quadrado #EAF0FA (raio 12), texto 15px 500 e apoio 14px secundário, centralizado
 * dentro do card branco. Com filtro de status, oferece voltar a todas do mesmo dia.
 */
export function ListEmpty({ state }: { state: ListState }) {
  const title = state.status
    ? `Nenhuma reserva com status “${STATUS_META[state.status].label}” neste dia.`
    : 'Nenhuma reserva neste dia.';
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="flex size-10 items-center justify-center rounded-button bg-tint text-navy">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-[15px] font-medium text-ink">{title}</p>
        <p className="text-[14px] text-ink-secondary">
          Escolha outro dia para ver as reservas dele.
        </p>
      </div>
      {state.status && (
        <Link
          href={listHref({ date: state.date })}
          className="inline-flex min-h-11 items-center text-[14px] font-medium text-navy underline"
        >
          Ver todas deste dia
        </Link>
      )}
    </div>
  );
}
