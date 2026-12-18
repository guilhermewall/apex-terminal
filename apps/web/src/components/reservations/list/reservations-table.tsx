import Link from 'next/link';
import { ResourceIcon } from '@/components/reservations/resource-icon';
import { StatusBadge } from '@/components/reservations/status-badge';
import type { ListRow } from '@/lib/reservations/list-row';

// Reservations.dc.html:16-22 (.t): 14px; th 14/12, 13px 500 secundário, fundo #F9FAFC, fio
// #E1E6EF; td 14/12, fio #EEF1F6; 24px nas pontas; última linha sem fio; hover #F7F9FC.
const EDGE = 'px-3 py-3.5 first:pl-6 last:pr-6';
const TH = `${EDGE} border-b border-border bg-surface-muted text-left text-[13px] font-medium text-ink-secondary`;
const TD = `${EDGE} border-b border-grid-line align-middle`;

/** Larguras das colunas do protótipo (Reservations.dc.html:96). */
const COLUMNS = [
  ['Horário', 'w-[12%]'],
  ['Recurso', 'w-[28%]'],
  ['Passageiro', 'w-[24%]'],
  ['Pessoas', 'w-[10%]'],
  ['Código', 'w-[12%]'],
  ['Status', 'w-[14%]'],
] as const;

/**
 * Tabela da listagem (Reservations.dc.html:93-111): `<table>` real, mínimo de 900px com rolagem
 * horizontal dentro do card. O código é o link para o detalhe; o `::after` dele cobre a linha
 * inteira (o `<tr>` é relativo), então clicar em qualquer ponto da linha abre a reserva, e o leitor
 * de tela ouve um link só por linha, com nome que diz qual reserva abre.
 */
export function ReservationsTable({ rows }: { rows: ListRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table
        aria-label="Reservas do dia"
        className="w-full min-w-[900px] border-separate border-spacing-0 overflow-clip text-[14px]"
      >
        <thead>
          <tr>
            {COLUMNS.map(([label, width]) => (
              <th key={label} scope="col" className={`${TH} ${width}`}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className="relative [&:hover>td]:bg-row-hover [&:last-child>td]:border-b-0"
            >
              <td className={TD}>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[18px] font-bold tracking-[-0.02em] text-navy tabular-nums">
                    {row.start}
                  </span>
                  <span className="text-[12px] text-ink-secondary tabular-nums">até {row.end}</span>
                </div>
              </td>
              <td className={TD}>
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-button bg-tint text-navy">
                    <ResourceIcon type={row.resourceType} />
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-medium">{row.resourceName}</span>
                    <span className="text-[13px] text-ink-secondary">{row.typeLine}</span>
                  </span>
                </div>
              </td>
              <td className={TD}>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span>{row.passengerName}</span>
                  {row.registration && (
                    <span className="font-mono text-[12px] text-ink-secondary">
                      {row.registration}
                    </span>
                  )}
                </div>
              </td>
              <td className={TD}>
                <span className="tabular-nums">{row.people}</span>
              </td>
              <td className={TD}>
                <Link
                  href={row.href}
                  aria-label={row.linkLabel}
                  className="inline-flex min-h-8 items-center font-mono font-medium text-navy underline hover:text-navy-hover after:absolute after:inset-0 after:content-['']"
                >
                  {row.code}
                </Link>
              </td>
              <td className={TD}>
                <StatusBadge status={row.status} size="md" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
