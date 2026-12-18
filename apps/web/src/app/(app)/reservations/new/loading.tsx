import { Skeleton } from '@/components/ui/skeleton';

/**
 * Carregamento da Nova reserva: o mesmo esqueleto da tela (NewReservation.dc.html no desktop;
 * foto, card sobreposto e campos do MobileNew.dc.html no celular), com o título real.
 */
export default function NewReservationLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando a nova reserva"
      className="flex flex-1 flex-col leading-[normal] md:mx-auto md:w-full md:max-w-[1240px] md:gap-6 md:px-12 md:py-10"
    >
      {/* Celular */}
      <div className="flex flex-col md:hidden">
        <div className="h-[200px] bg-photo-placeholder" />
        <div className="relative mx-4 -mt-14 flex flex-col gap-2.5 rounded-modal-sm bg-surface px-[18px] pt-[18px] pb-4 shadow-hero-card">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-7 w-48" />
          <div className="flex gap-2">
            <Skeleton className="h-7 w-32 rounded-chip" />
            <Skeleton className="h-7 w-28 rounded-chip" />
          </div>
        </div>
        <div className="flex flex-col gap-2.5 px-4 pt-5">
          <Skeleton className="h-5 w-20" />
          <div className="grid grid-cols-2 gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[58px] rounded-button" />
            ))}
          </div>
          <Skeleton className="mt-3 h-[70px] rounded-banner" />
        </div>
      </div>

      {/* Desktop */}
      <div className="hidden flex-col gap-2 md:flex">
        <span className="min-h-8 text-sm text-ink-secondary">‹ Reservas</span>
        <span className="text-[34px] font-semibold tracking-[-0.025em]">Nova reserva</span>
      </div>
      <div className="hidden flex-wrap items-start gap-6 md:flex">
        <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-4">
          <div className="flex items-end justify-between">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-11 w-[200px] rounded-input" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              'w-[74px]',
              'w-[92px]',
              'w-[66px]',
              'w-[80px]',
              'w-[116px]',
              'w-[86px]',
              'w-[92px]',
            ].map((width) => (
              <Skeleton key={width} className={`h-10 rounded-chip ${width}`} />
            ))}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3.5">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="overflow-hidden rounded-card border border-border bg-surface">
                <div className="aspect-[16/10] bg-photo-placeholder" />
                <div className="flex flex-col gap-2 px-4 pt-3.5 pb-4">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-4 w-36" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-[2_1_340px] flex-col gap-5">
          <Skeleton className="h-[230px] rounded-card" />
          <Skeleton className="h-[520px] rounded-card" />
        </div>
      </div>
    </div>
  );
}
