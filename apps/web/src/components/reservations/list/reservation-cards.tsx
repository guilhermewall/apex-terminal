import Link from 'next/link';
import { ResourceIcon } from '@/components/reservations/resource-icon';
import { StatusBadge } from '@/components/reservations/status-badge';
import type { ListRow } from '@/lib/reservations/list-row';

/**
 * Cartões da listagem no celular (MobileList.dc.html:41-50): o cartão inteiro é o link; horário à
 * esquerda separado por fio tracejado (o nome do link é o próprio conteúdo), recurso com ícone navy, linha do passageiro e o selo
 * pequeno (4px 10px, como no protótipo). A coluna do horário tem 62px de conteúdo + 12 de respiro +
 * 2 de fio no protótipo (content-box); aqui, em border-box, são 76px.
 */
export function ReservationCards({ rows }: { rows: ListRow[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((row) => (
        <li key={row.id}>
          <Link
            href={row.href}
            className="flex items-stretch gap-3.5 rounded-card bg-surface p-3.5 text-ink no-underline shadow-list-card hover:text-ink"
          >
            <span className="flex w-[76px] shrink-0 flex-col justify-center border-r-2 border-dashed border-border pr-3">
              <span className="text-[20px] font-bold tracking-[-0.03em] text-navy tabular-nums">
                {row.start}
              </span>
              <span className="text-[12px] text-ink-secondary tabular-nums">até {row.end}</span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="flex items-center gap-[7px] text-[15px] font-semibold">
                <ResourceIcon
                  type={row.resourceType}
                  size={16}
                  strokeWidth={1.8}
                  className="shrink-0 text-navy"
                />
                {row.resourceName}
              </span>
              <span className="text-[13px] text-ink-secondary">{row.mobileLine}</span>
              <StatusBadge status={row.status} size="xs" className="self-start" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
