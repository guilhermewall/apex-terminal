import { Logo } from '@/components/brand/logo';
import { Skeleton } from '@/components/ui/skeleton';

/** Larguras das abas de status (Todas, Pendente, Confirmada, Check-in feito, Concluída, Cancelada). */
const TAB_WIDTHS = ['w-[84px]', 'w-[118px]', 'w-[132px]', 'w-[150px]', 'w-[124px]', 'w-[122px]'];
const SKELETON_ROWS = [1, 2, 3, 4, 5, 6];

/** Bloco translúcido sobre o navy (o skeleton claro do protótipo só existe dentro do card). */
const ON_NAVY = 'block rounded-md bg-white/10';

/**
 * Carregamento da listagem. Desktop: o estado `carregando` do Reservations.dc.html:84-91 dentro do
 * card (cabeçalho de 47px #F9FAFC, 6 linhas de 72px na grade 12/28/24/10/12/14% com os blocos do
 * protótipo), sob a faixa navy com o lugar do título, do seletor de dia e das abas. Celular: o
 * mesmo topo do MobileList (header, faixa de dias, abas) e cartões em skeleton.
 */
export default function ReservationsLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando reservas"
      className="flex flex-1 flex-col leading-[normal]"
    >
      {/* Celular */}
      <div className="flex flex-1 flex-col md:hidden">
        <div className="flex shrink-0 flex-col gap-3.5 bg-navy px-5 pt-3 pb-[58px] text-white">
          <div className="flex min-h-11 items-center justify-between">
            <Logo variant="light" size="sm" terminal={false} />
            <span className="mr-[5px] size-[34px] rounded-full bg-white/20" />
          </div>
          <span className="text-[30px] leading-[1.05] font-semibold tracking-[-0.025em]">
            Reservas
          </span>
        </div>
        <div className="relative mx-4 -mt-11 grid grid-cols-7 gap-0.5 rounded-modal-sm bg-surface p-2 shadow-day-strip">
          {[1, 2, 3, 4, 5, 6, 7].map((day) => (
            <span key={day} className="flex min-h-[52px] items-center justify-center">
              <Skeleton className="h-9 w-7" />
            </span>
          ))}
        </div>
        <div className="flex gap-1.5 overflow-hidden px-4 pt-3.5 pb-3">
          {TAB_WIDTHS.map((width) => (
            <Skeleton key={width} className={`h-10 shrink-0 rounded-chip ${width}`} />
          ))}
        </div>
        <div className="flex flex-col gap-2.5 px-4">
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
      </div>

      {/* Desktop */}
      <div className="hidden flex-1 flex-col md:flex">
        <div className="flex flex-col gap-6 bg-navy px-12 pt-9 pb-[104px]">
          <div className="flex max-w-[1144px] flex-wrap items-end justify-between gap-5">
            <div className="flex flex-col gap-2.5">
              <span className={`${ON_NAVY} h-4 w-44`} />
              <span className={`${ON_NAVY} h-10 w-[420px] max-w-full`} />
            </div>
            <span className={`${ON_NAVY} h-[50px] w-[230px] rounded-[14px]`} />
          </div>
          <div className="flex flex-wrap gap-2">
            {TAB_WIDTHS.map((width) => (
              <span key={width} className={`${ON_NAVY} h-[42px] rounded-chip ${width}`} />
            ))}
          </div>
        </div>
        <div className="-mt-[72px] flex max-w-[1240px] flex-col gap-5 px-12 pb-10">
          <div className="overflow-hidden rounded-modal-sm bg-surface shadow-floating">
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
        </div>
      </div>
    </div>
  );
}
