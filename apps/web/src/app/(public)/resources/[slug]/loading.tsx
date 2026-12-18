/**
 * Carregamento da galeria: o mesmo painel (véu e card de 1120px no desktop; página branca com o
 * carrossel no celular) com os blocos em skeleton. Sem links nem CTA: a sessão ainda não foi lida.
 */
export default function ResourceLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando o recurso"
      className="min-h-dvh bg-surface md:bg-gallery-mat"
    >
      <div className="md:flex md:min-h-dvh md:items-start md:justify-center md:bg-ink/62 md:px-6 md:py-10">
        <div className="w-full bg-surface md:max-w-[1120px] md:overflow-hidden md:rounded-modal md:shadow-gallery">
          <span className="skeleton h-[300px] rounded-none md:hidden" />
          <div className="flex flex-col gap-2 px-5 pt-5 md:border-b md:border-border md:px-6 md:py-[18px]">
            <span className="skeleton h-4 w-52" />
            <span className="skeleton h-8 w-64" />
          </div>
          <div className="md:p-6">
            <div className="hidden grid-cols-4 grid-rows-[repeat(2,190px)] gap-2 overflow-hidden rounded-[14px] md:grid">
              <span className="skeleton col-span-2 row-span-2 h-auto rounded-none" />
              <span className="skeleton h-auto rounded-none" />
              <span className="skeleton h-auto rounded-none" />
              <span className="skeleton h-auto rounded-none" />
              <span className="skeleton h-auto rounded-none" />
            </div>
            <div className="flex flex-col gap-[18px] px-5 pt-[18px] pb-6 md:mt-7 md:flex-row md:flex-wrap md:items-start md:gap-8 md:p-0">
              <div className="flex min-w-0 flex-col gap-3 md:flex-[3_1_420px]">
                <span className="skeleton h-4 w-full" />
                <span className="skeleton h-4 w-11/12" />
                <span className="skeleton h-4 w-2/3" />
              </div>
              <div className="flex min-w-0 flex-col gap-3.5 md:flex-[2_1_300px] md:rounded-card md:border md:border-border md:p-5">
                <span className="skeleton h-5 w-40" />
                <div className="grid grid-cols-2 gap-2">
                  <span className="skeleton h-[58px] rounded-button md:h-[62px]" />
                  <span className="skeleton h-[58px] rounded-button md:h-[62px]" />
                  <span className="skeleton h-[58px] rounded-button md:h-[62px]" />
                  <span className="skeleton h-[58px] rounded-button md:h-[62px]" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
