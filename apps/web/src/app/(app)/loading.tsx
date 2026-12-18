/**
 * Carregamento padrão da área autenticada: a faixa navy e o card branco subindo sobre ela, com
 * linhas de skeleton (o estado `carregando` do Reservations.dc.html:84-91: 72px por linha, ícone
 * 40px raio 12, brilho parado com prefers-reduced-motion). Telas com skeleton próprio o substituem.
 */
export default function AppLoading() {
  return (
    <div aria-busy="true" aria-label="Carregando" className="flex flex-1 flex-col">
      <div className="shrink-0 bg-navy px-5 pt-6 pb-[58px] md:px-12 md:pt-9 md:pb-[104px]">
        <div className="md:mx-auto md:w-full md:max-w-[1144px]">
          <span className="block h-[34px] w-56 max-w-full rounded-md bg-white/10 md:h-10 md:w-96" />
        </div>
      </div>
      <div className="mx-4 -mt-11 md:-mt-[72px] md:mx-auto md:w-full md:max-w-[1240px] md:px-12 md:pb-10">
        <div className="overflow-hidden rounded-[18px] bg-surface shadow-floating">
          {[1, 2, 3, 4, 5, 6].map((row) => (
            <div
              key={row}
              className="flex min-h-[72px] items-center gap-3 border-b border-grid-line px-4 last:border-b-0 md:px-6"
            >
              <span className="skeleton h-[18px] w-[60px] shrink-0" />
              <span className="skeleton size-10 shrink-0 rounded-xl" />
              <span className="skeleton h-3.5 w-[140px] min-w-0" />
              <span className="skeleton ml-auto hidden h-[26px] w-24 rounded-chip sm:block" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
