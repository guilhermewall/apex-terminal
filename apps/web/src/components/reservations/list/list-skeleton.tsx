'use client';

// Client Component só para o RSC mandar o fallback como uma referência curta, sem expandir o
// skeleton dentro da linha da página (ver a página da listagem).
import { Skeleton } from '@/components/ui/skeleton';

const SKELETON_ROWS = [1, 2, 3, 4, 5, 6];

/** Anunciado como "carregando", a não ser que já esteja dentro de algo que anuncia (loading.tsx). */
const busy = (announce: boolean) =>
  announce ? ({ 'aria-busy': true, 'aria-label': 'Carregando reservas' } as const) : {};

/**
 * Skeleton só da região de dados, usado pelo `loading.tsx` (primeira carga) e pelo limite de
 * Suspense da página (troca de filtro, dia ou página): a faixa, os filtros e o campo de data
 * continuam reais, como no estado `carregando` do protótipo, em que só o card fica em skeleton.
 */
export function ListCardsSkeleton({ announce = true }: { announce?: boolean }) {
  return (
    <div {...busy(announce)} className="flex flex-col gap-2.5">
      {[1, 2, 3, 4, 5].map((card) => (
        <div key={card} className="flex gap-3.5 rounded-card bg-surface p-3.5 shadow-list-card">
          <span className="flex w-[76px] shrink-0 flex-col justify-center gap-1.5 border-r-2 border-dashed border-border pr-3">
            <Skeleton className="h-5 w-12" />
            <Skeleton className="h-3 w-10" />
          </span>
          <span className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-[22px] w-24 rounded-chip" />
          </span>
        </div>
      ))}
    </div>
  );
}

/** Desktop: o estado `carregando` do Reservations.dc.html:84-91 dentro do card. */
export function ListTableSkeleton({ announce = true }: { announce?: boolean }) {
  return (
    <div
      {...busy(announce)}
      className="overflow-hidden rounded-modal-sm bg-surface shadow-floating"
    >
      <div className="overflow-x-auto">
        <div className="flex min-w-[900px] flex-col">
          <div className="h-[47px] border-b border-border bg-surface-muted" />
          {SKELETON_ROWS.map((row) => (
            <div
              key={row}
              className="grid min-h-[72px] grid-cols-[12%_28%_24%_10%_12%_14%] items-center border-b border-grid-line"
            >
              <span className="px-6">
                <Skeleton className="h-[18px] w-[60px]" />
              </span>
              <span className="flex items-center gap-3 px-3">
                <Skeleton className="size-10 shrink-0 rounded-button" />
                <Skeleton className="h-3.5 w-[140px]" />
              </span>
              <span className="px-3">
                <Skeleton className="h-3.5 w-[130px]" />
              </span>
              <span className="px-3">
                <Skeleton className="h-3.5 w-[30px]" />
              </span>
              <span className="px-3">
                <Skeleton className="h-3.5 w-20" />
              </span>
              <span className="pr-6 pl-3">
                <Skeleton className="h-[26px] w-24 rounded-chip" />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
