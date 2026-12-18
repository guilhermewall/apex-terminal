import { BoardRegionSkeleton, MobileRegionSkeleton } from '@/components/admin/board-skeleton';

/** Bloco translúcido sobre o navy (o skeleton claro só existe dentro dos cards). */
const ON_NAVY = 'block rounded-md bg-white/10';

/**
 * Carregamento do admin de slots (primeira entrada na rota): as faixas com o lugar do título e da
 * navegação de dia, e as regiões em skeleton. As navegações dentro da página (clique no mapa,
 * troca de dia) usam o fallback do <Suspense> com chave da própria página.
 */
export default function AdminSlotsLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando os slots"
      className="flex flex-1 flex-col leading-[normal]"
    >
      {/* Celular */}
      <div className="flex flex-1 flex-col md:hidden">
        <div className="flex shrink-0 flex-col gap-1.5 bg-navy px-3 pt-2.5 pb-5 text-white">
          <span className="min-h-11" />
          <div className="flex flex-col gap-0.5 px-2">
            <span className="text-[28px] font-semibold tracking-[-0.025em]">Slots</span>
            <span className={`${ON_NAVY} h-4 w-56`} />
          </div>
        </div>
        <MobileRegionSkeleton announce={false} />
      </div>

      {/* Desktop */}
      <div className="hidden flex-1 flex-col md:flex">
        <div className="flex flex-col gap-2.5 bg-navy px-12 pt-9 pb-[104px]">
          <div className="mx-auto w-full max-w-[1144px]">
            <span className={`${ON_NAVY} h-4 w-[520px] max-w-full`} />
          </div>
          <div className="mx-auto flex w-full max-w-[1144px] flex-wrap items-end justify-between gap-4">
            <span className={`${ON_NAVY} h-10 w-[420px] max-w-full`} />
            <span className={`${ON_NAVY} h-[50px] w-[230px] rounded-[14px]`} />
          </div>
        </div>
        <div className="-mt-[72px] mx-auto flex w-full max-w-[1240px] flex-wrap items-start gap-6 px-12 pb-10">
          <BoardRegionSkeleton announce={false} />
        </div>
      </div>
    </div>
  );
}
