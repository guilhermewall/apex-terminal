import { Logo } from '@/components/brand/logo';
import { Hero } from '@/components/public/hero';
import { ResultsSkeleton, SearchFormSkeleton } from '@/components/public/results-skeleton';
import { resolveHomePhoto } from '@/lib/resources/photo';

/**
 * Carregamento da Home (primeira carga ou chegada de outra página): a faixa já é a real, com o
 * logo no lugar do cabeçalho (a sessão ainda não foi lida, então nenhum botão de conta aparece
 * para não mostrar "Entrar" a quem já entrou); o card de busca e os resultados ficam em skeleton.
 * Uma nova busca na própria Home não passa por aqui: só a região de resultados troca, pelo
 * <Suspense key> da página.
 */
export default function HomeLoading() {
  return (
    <div aria-busy="true" aria-label="Carregando horários livres">
      <Hero
        header={
          <div className="relative flex items-center px-4 py-3 text-white md:px-0 md:py-6">
            <span className="flex min-h-11 items-center">
              <Logo variant="light" size="sm" className="md:hidden" />
              <span className="hidden md:flex">
                <Logo variant="light" size="lg" />
              </span>
            </span>
          </div>
        }
        photo={resolveHomePhoto()}
        nextFree={null}
      />
      <SearchFormSkeleton />
      <div id="recursos">
        <ResultsSkeleton announce={false} />
      </div>
    </div>
  );
}
