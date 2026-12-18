import { Skeleton } from '@/components/ui/skeleton';

/**
 * Carregamento do Detalhe: a mesma estrutura da tela (faixa de foto, cartão sobreposto, seções),
 * com blocos de skeleton. Celular (MobileDetail.dc.html) e desktop (Detail.dc.html).
 */
export default function ReservationDetailLoading() {
  return (
    <div aria-busy="true" aria-label="Carregando a reserva" className="flex flex-1 flex-col">
      {/* Celular */}
      <div className="flex flex-col md:hidden">
        <div className="h-[190px] bg-photo-placeholder" />
        <div className="relative mx-4 -mt-12 flex flex-col gap-2 rounded-modal-sm bg-surface px-5 pt-[18px] pb-[18px] drop-shadow-ticket-sm">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-[38px] w-52" />
          <div className="mt-3 flex justify-between border-t-2 border-dashed border-border pt-3.5">
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-8 w-20" />
          </div>
        </div>
        <div className="flex flex-col gap-3.5 px-4 pt-4 pb-5">
          <Skeleton className="h-[150px] rounded-card" />
          <Skeleton className="h-[120px] rounded-card" />
        </div>
      </div>

      {/* Desktop */}
      <div className="hidden max-w-[1240px] flex-col gap-6 px-12 pt-8 pb-12 md:mx-auto md:flex md:w-full">
        <span className="flex min-h-8 items-center text-sm text-ink-secondary">‹ Reservas</span>
        <div className="flex flex-col">
          <div className="h-[240px] rounded-modal bg-photo-placeholder" />
          <div className="relative mx-7 -mt-[72px] flex flex-col gap-3.5 rounded-modal-sm bg-surface px-[30px] py-[26px] drop-shadow-ticket">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-[64px] w-80" />
            <Skeleton className="h-4 w-64" />
          </div>
        </div>
        <div className="flex gap-3">
          <Skeleton className="h-12 w-[180px] rounded-button" />
          <Skeleton className="h-12 w-[170px] rounded-button" />
        </div>
        <div className="flex flex-wrap items-start gap-6">
          <Skeleton className="h-[260px] min-w-0 flex-[3_1_478px] rounded-card" />
          <Skeleton className="h-[260px] min-w-0 flex-[2_1_378px] rounded-card" />
        </div>
      </div>
    </div>
  );
}
