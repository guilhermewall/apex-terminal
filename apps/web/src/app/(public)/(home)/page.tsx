import type { LocalDate } from '@apex/contracts';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FaqSection } from '@/components/public/faq-section';
import { Hero } from '@/components/public/hero';
import { PublicHeader } from '@/components/public/public-header';
import { PublicResults } from '@/components/public/public-results';
import { ResultsSkeleton } from '@/components/public/results-skeleton';
import { SearchForm } from '@/components/public/search-form';
import { getSession, type SessionUser, toSessionUser } from '@/lib/auth/session';
import { saoPauloToday } from '@/lib/format/datetime';
import { loadPublicAvailabilitySafe, type PublicAvailability } from '@/lib/public/availability';
import { nextFreeCard } from '@/lib/public/next-free';
import { parsePublicSearch, type PublicSearch } from '@/lib/public/search';
import { resolveHomePhoto } from '@/lib/resources/photo';

export const metadata: Metadata = { title: 'Disponibilidade' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * Home pública (Home.dc.html no desktop, MobileHome.dc.html no celular): o que está livre no
 * Terminal E, sem conta. Só fala com endpoints públicos (`publicCache`); a sessão decide o link da
 * conta e para onde vai cada horário (`bookingHref`), nunca busca dado de reserva. Com a API fora,
 * `availability` é null (R5): a página continua de pé, o hero fica sem o cartão e os resultados
 * mostram o banner de rede.
 *
 * Contorno do travamento de navegação no build de produção (README, "Decisões e desvios"; o mesmo
 * padrão de app/(app)/reservations/page.tsx): a faixa (hero com o cabeçalho) e o card de busca
 * ficam fora de qualquer <Suspense>; só a região de resultados fica num <Suspense> com chave nova a
 * cada resposta (`regionKey`: a busca e o `fetchedAt`). Sem o limite novo, a transição do App
 * Router de uma busca (`router.push` com outros `searchParams`) ou de um "Tentar novamente"
 * (`router.refresh`) às vezes nunca terminava, porque o React 19.2 do Next 15.5 ficava suspenso em
 * linhas do payload RSC que já tinham chegado. O card de busca leva `key` da busca: voltar ou
 * avançar no histórico repõe os campos com os valores da URL.
 */
export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const now = new Date();
  const today = saoPauloToday(now);
  const search = parsePublicSearch(await searchParams, now);
  const [session, availability] = await Promise.all([
    getSession(),
    loadPublicAvailabilitySafe(search, now),
  ]);
  // Só o necessário para o destino do "Reservar"; o token nunca sai do servidor.
  const user = session ? toSessionUser(session) : null;
  const view = `${search.type}|${search.date}|${search.period}|${search.people}`;
  const regionKey = `${view}#${availability?.fetchedAt ?? now.toISOString()}`;

  return (
    <>
      <Hero
        header={<PublicHeader signedIn={session !== null} />}
        photo={resolveHomePhoto()}
        nextFree={availability ? nextFreeCard(availability, search.people) : null}
      />
      {/* Card de busca sobre a foto: −84px no desktop (Home.dc.html:96), −116px no celular
          (MobileHome.dc.html:47). */}
      <div className="relative mx-auto -mt-[84px] hidden max-w-[1240px] px-12 md:block">
        <SearchForm key={view} layout="desktop" search={search} today={today} />
      </div>
      <div className="relative mx-3 -mt-[116px] md:hidden">
        <SearchForm key={view} layout="mobile" search={search} today={today} />
      </div>
      <main id="recursos">
        <Suspense key={regionKey} fallback={<ResultsSkeleton />}>
          <ResultsRegion availability={availability} search={search} today={today} user={user} />
        </Suspense>
      </main>
      <FaqSection />
    </>
  );
}

/**
 * Componente async de propósito (não espera nada), como as regiões da listagem: o RSC manda a
 * região numa linha própria do payload, e a linha da página fica pequena, com a faixa, a busca e o
 * limite de Suspense dentro dela.
 */
async function ResultsRegion(props: {
  availability: PublicAvailability | null;
  search: PublicSearch;
  today: LocalDate;
  user: SessionUser | null;
}) {
  return <PublicResults {...props} />;
}
