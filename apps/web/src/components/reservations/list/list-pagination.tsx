import type { PaginationMeta } from '@apex/contracts';
import Link from 'next/link';
import { cx } from '@/components/ui/cx';
import { type ListState, listHref, pageItems } from '@/lib/reservations/list-query';

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d={direction === 'left' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} />
    </svg>
  );
}

const CELL = 'flex size-11 items-center justify-center rounded-button no-underline';

/** "Reservas 1 a 10 de 31". */
function rangeText({ page, pageSize, total }: PaginationMeta): string {
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return `Reservas ${from} a ${to} de ${total}`;
}

/**
 * Rodapé do card da tabela (Reservations.dc.html:113-123): o intervalo à esquerda e a paginação
 * (alvos 44px, raio 12; atual navy). Sem página anterior, a seta fica cinza #9AA4B6 e não é link.
 */
export function DesktopPagination({ state, meta }: { state: ListState; meta: PaginationMeta }) {
  const href = (page: number) => listHref({ ...state, page });
  const { page, totalPages } = meta;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-3.5 text-[14px] text-ink-tertiary">
      <span>{rangeText(meta)}</span>
      {totalPages > 1 && (
        <nav aria-label="Paginação" className="flex gap-1.5">
          {page > 1 ? (
            <Link
              href={href(page - 1)}
              aria-label="Página anterior"
              className={cx(CELL, 'text-navy')}
            >
              <Chevron direction="left" />
            </Link>
          ) : (
            <span aria-hidden="true" className={cx(CELL, 'text-ink-faint')}>
              <Chevron direction="left" />
            </span>
          )}
          {pageItems(page, totalPages).map((item, i) =>
            item === 'gap' ? (
              <span key={`gap-${i}`} aria-hidden="true" className={cx(CELL, 'text-ink-secondary')}>
                …
              </span>
            ) : (
              <Link
                key={item}
                href={href(item)}
                aria-current={item === page ? 'page' : undefined}
                className={cx(
                  CELL,
                  item === page ? 'bg-navy font-semibold text-white hover:text-white' : 'text-navy',
                )}
              >
                {item}
              </Link>
            ),
          )}
          {page < totalPages ? (
            <Link
              href={href(page + 1)}
              aria-label="Próxima página"
              className={cx(CELL, 'text-navy')}
            >
              <Chevron direction="right" />
            </Link>
          ) : (
            <span aria-hidden="true" className={cx(CELL, 'text-ink-faint')}>
              <Chevron direction="right" />
            </span>
          )}
        </nav>
      )}
    </div>
  );
}

const MOBILE_LINK = 'inline-block min-h-8 leading-8 text-navy underline';

/** Celular (MobileList.dc.html:51): "Página 1 de 4. Próxima página", centralizado, 13px. */
export function MobilePagination({ state, meta }: { state: ListState; meta: PaginationMeta }) {
  const { page, totalPages } = meta;
  if (totalPages <= 1) return null;
  return (
    <p className="mt-1 text-center text-[13px] text-ink-secondary">
      Página {page} de {totalPages}.{' '}
      {page > 1 && (
        <>
          <Link href={listHref({ ...state, page: page - 1 })} className={MOBILE_LINK}>
            Página anterior
          </Link>
          {page < totalPages && ' · '}
        </>
      )}
      {page < totalPages && (
        <Link href={listHref({ ...state, page: page + 1 })} className={MOBILE_LINK}>
          Próxima página
        </Link>
      )}
    </p>
  );
}
