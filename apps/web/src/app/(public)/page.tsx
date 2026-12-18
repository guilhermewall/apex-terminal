import type { Metadata } from 'next';
import { FaqSection } from '@/components/public/faq-section';
import { Hero } from '@/components/public/hero';
import { PublicHeader } from '@/components/public/public-header';
import { getSession } from '@/lib/auth/session';
import { loadPublicAvailabilitySafe } from '@/lib/public/availability';
import { nextFreeCard } from '@/lib/public/next-free';
import { parsePublicSearch } from '@/lib/public/search';
import { resolveHomePhoto } from '@/lib/resources/photo';

export const metadata: Metadata = { title: 'Disponibilidade' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * Home pública (Home.dc.html no desktop, MobileHome.dc.html no celular): o que está livre no
 * Terminal E, sem conta. Só fala com endpoints públicos (`publicCache`); a sessão decide apenas o
 * link da conta. Com a API fora, `availability` é null (R5): a página continua de pé, o hero fica
 * sem o cartão, e a Tarefa 4 mostra o aviso de rede na região de resultados.
 *
 * A faixa (hero com o cabeçalho; a busca entra na Tarefa 4) fica fora de qualquer <Suspense> com
 * chave: é o contorno do travamento de navegação no build de produção (README, "Decisões e
 * desvios"). A Tarefa 4 põe os resultados em `#recursos`, num <Suspense key> novo a cada resposta.
 */
export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const now = new Date();
  const search = parsePublicSearch(await searchParams, now);
  const [session, availability] = await Promise.all([
    getSession(),
    loadPublicAvailabilitySafe(search, now),
  ]);

  return (
    <>
      <Hero
        header={<PublicHeader signedIn={session !== null} />}
        photo={resolveHomePhoto()}
        nextFree={availability ? nextFreeCard(availability, search.people) : null}
      />
      {/* Busca e resultados por tipo: Tarefa 4. */}
      <main id="recursos" />
      <FaqSection />
    </>
  );
}
