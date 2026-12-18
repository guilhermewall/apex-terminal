'use client';

// Client Component só para o RSC mandar o fallback como uma referência curta, sem expandir o
// skeleton dentro da linha da página (o mesmo motivo do list-skeleton da listagem).
import { Skeleton } from '@/components/ui/skeleton';

const busy = (announce: boolean) =>
  announce ? ({ 'aria-busy': true, 'aria-label': 'Carregando horários livres' } as const) : {};

const DESKTOP_GROUPS = [1, 2];
const CARDS = [1, 2, 3];

/** Card do desktop no formato do real (borda, foto 4:3, nome, local e horários). */
function DesktopCard() {
  return (
    <div className="flex flex-col overflow-hidden rounded-card border border-border bg-surface">
      <Skeleton className="block aspect-[4/3] w-full rounded-none" />
      <div className="flex flex-col gap-3 px-[18px] pt-4 pb-[18px]">
        <span className="flex flex-col gap-1.5">
          <Skeleton className="block h-[18px] w-36" />
          <Skeleton className="block h-3.5 w-28" />
        </span>
        <span className="flex gap-1.5">
          <Skeleton className="block h-[29px] w-[58px] rounded-lg" />
          <Skeleton className="block h-[29px] w-[58px] rounded-lg" />
        </span>
      </div>
    </div>
  );
}

function MobileCard() {
  return (
    <div className="flex flex-[0_0_244px] flex-col overflow-hidden rounded-card bg-surface shadow-list-card">
      <Skeleton className="block aspect-[4/3] w-full rounded-none" />
      <div className="flex flex-col gap-2 px-3.5 pt-3 pb-3.5">
        <Skeleton className="block h-4 w-32" />
        <Skeleton className="block h-3 w-24" />
        <Skeleton className="block h-[26px] w-[52px] rounded-[7px]" />
      </div>
    </div>
  );
}

/**
 * Skeleton da região de resultados, usado pelo `loading.tsx` (primeira carga) e pelo limite de
 * Suspense da página (nova busca): a faixa e o card de busca continuam reais, só os resultados
 * trocam. Mesmas medidas da região real (Home.dc.html:133-147, MobileHome.dc.html:62-66).
 */
export function ResultsSkeleton({ announce = true }: { announce?: boolean }) {
  return (
    <div {...busy(announce)}>
      <div
        data-results="desktop"
        className="mx-auto hidden max-w-[1240px] px-12 pt-[72px] pb-10 md:block"
      >
        <div className="flex flex-col gap-2 pb-8">
          <Skeleton className="block h-[41px] w-[440px] max-w-full" />
          <Skeleton className="block h-4 w-[560px] max-w-full" />
        </div>
        {DESKTOP_GROUPS.map((group) => (
          <div key={group} className="flex flex-wrap gap-8 border-t border-border py-10">
            <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-2.5">
              <Skeleton className="block h-7 w-32" />
              <Skeleton className="block h-4 w-56 max-w-full" />
              <Skeleton className="block h-4 w-44 max-w-full" />
            </div>
            <div className="grid min-w-0 flex-[999_1_600px] grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-5">
              {CARDS.map((card) => (
                <DesktopCard key={card} />
              ))}
            </div>
          </div>
        ))}
      </div>

      <div data-results="mobile" className="flex flex-col gap-8 pt-9 pb-8 md:hidden">
        <div className="flex flex-col gap-1.5 px-4">
          <Skeleton className="block h-[29px] w-64 max-w-full" />
          <Skeleton className="block h-3.5 w-48" />
        </div>
        {DESKTOP_GROUPS.map((group) => (
          <div key={group}>
            <div className="flex items-baseline justify-between px-4 pb-3">
              <Skeleton className="block h-6 w-28" />
              <Skeleton className="block h-3.5 w-20" />
            </div>
            <div className="flex gap-3 overflow-hidden px-4 pb-1">
              <MobileCard />
              <MobileCard />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Lugar do card de busca no `loading.tsx` (primeira carga, sem os parâmetros ainda): mesmas
 * caixas do card real, sobrepostas à faixa como ele (−84px no desktop, −116px no celular).
 */
export function SearchFormSkeleton() {
  return (
    <>
      <div className="relative mx-auto -mt-[84px] hidden max-w-[1240px] px-12 md:block">
        <div className="flex min-h-[84px] items-center gap-4 rounded-[22px] bg-surface px-[28px] py-2.5 shadow-search">
          {[1, 2, 3, 4].map((field) => (
            <span key={field} className="flex flex-1 flex-col gap-2">
              <Skeleton className="block h-3 w-24" />
              <Skeleton className="block h-5 w-32" />
            </span>
          ))}
          <Skeleton className="block h-16 w-[230px] rounded-card" />
        </div>
      </div>
      <div className="relative mx-3 -mt-[116px] flex flex-col gap-2 rounded-modal bg-surface p-3 shadow-search-mobile md:hidden">
        <Skeleton className="block h-[66px] w-full rounded-input-mobile" />
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="block h-[66px] w-full rounded-input-mobile" />
          <Skeleton className="block h-[66px] w-full rounded-input-mobile" />
        </div>
        <Skeleton className="block h-16 w-full rounded-input-mobile" />
        <Skeleton className="block h-[54px] w-full rounded-button-mobile" />
      </div>
    </>
  );
}
