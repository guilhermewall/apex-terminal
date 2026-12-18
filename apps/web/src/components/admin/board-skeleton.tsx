import { Skeleton } from '@/components/ui/skeleton';

/** Trilhas no esqueleto: o protótipo tem seis recursos (AdminSlots.dc.html:211-218). */
const TRACKS = [1, 2, 3, 4, 5, 6];
const CHIP_WIDTHS = ['w-[132px]', 'w-[128px]', 'w-[84px]', 'w-[84px]', 'w-[92px]'];

/**
 * Carregamento da região do mapa no desktop: o card "Mapa do dia" (mesmas medidas, título real e
 * trilhas em skeleton) e o card da lista, no lugar de AdminSlots.dc.html:75-123. O protótipo não
 * tem estado de carregamento nesta tela; segue o skeleton da listagem (`.sk`).
 */
export function BoardRegionSkeleton({ announce = true }: { announce?: boolean }) {
  return (
    <div
      {...(announce && { 'aria-busy': true, 'aria-label': 'Carregando o mapa do dia' })}
      className="flex min-w-0 flex-[3_1_520px] flex-col gap-5"
    >
      <div className="flex flex-col gap-3 rounded-modal-sm bg-surface px-6 pt-[22px] pb-5 shadow-floating">
        <div className="flex flex-col gap-2.5">
          <span className="text-xl font-semibold">Mapa do dia</span>
          <Skeleton className="h-4 w-[440px] max-w-full" />
        </div>
        <Skeleton className="mt-1 ml-[132px] h-3.5 w-[calc(100%-132px)]" />
        {TRACKS.map((track) => (
          <div key={track} className="grid grid-cols-[132px_minmax(0,1fr)] items-center">
            <Skeleton className="h-4 w-[100px]" />
            <span className="h-10 rounded-input bg-canvas" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-4 rounded-modal-sm border border-border bg-surface px-6 py-[18px]">
        <Skeleton className="h-5 w-[260px]" />
        {[1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-10 w-full" />
        ))}
      </div>
    </div>
  );
}

/** Carregamento no celular: chips, o resumo e cartões (MobileAdminSlots.dc.html:44-74). */
export function MobileRegionSkeleton({ announce = true }: { announce?: boolean }) {
  return (
    <div
      {...(announce && { 'aria-busy': true, 'aria-label': 'Carregando os slots' })}
      className="flex flex-col"
    >
      <div className="flex gap-1.5 overflow-hidden px-4 pt-3.5 pb-2">
        {CHIP_WIDTHS.map((width, i) => (
          <Skeleton key={i} className={`h-10 shrink-0 rounded-chip ${width}`} />
        ))}
      </div>
      <div className="flex flex-col gap-2.5 px-4 pt-1">
        <div className="flex flex-col gap-2 rounded-card bg-surface p-3.5 shadow-list-card">
          <Skeleton className="h-5 w-[180px]" />
          <span className="mini-track-grid h-[22px] rounded-md" />
          <Skeleton className="h-3 w-full" />
        </div>
        {[1, 2, 3].map((card) => (
          <div
            key={card}
            className="flex h-[76px] items-center gap-3 rounded-card bg-surface px-3 shadow-list-card"
          >
            <Skeleton className="h-[48px] w-1.5" />
            <Skeleton className="h-6 w-[150px]" />
            <Skeleton className="ml-auto h-6 w-[72px] rounded-chip" />
          </div>
        ))}
      </div>
    </div>
  );
}
