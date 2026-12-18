import type { ResourceResponse } from '@apex/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Amenities } from '@/components/public/gallery/amenities';
import { Carousel } from '@/components/public/gallery/carousel';
import { Mosaic } from '@/components/public/gallery/mosaic';
import { type GalleryAudience, TimePicker } from '@/components/public/gallery/time-picker';
import { capacityText } from '@/components/reservations/capacity-chip';
import { PEOPLE_ICON_PATH, RESOURCE_ICON_PATHS } from '@/components/reservations/resource-icon';
import { getSession, toSessionUser } from '@/lib/auth/session';
import { formatShortDay, noonInSaoPaulo } from '@/lib/format/datetime';
import { bookingHref } from '@/lib/public/booking-href';
import {
  closeHref,
  compactCapacity,
  locationLine,
  photosLabel,
  usageText,
} from '@/lib/public/gallery';
import { fetchPublicResource, loadResourcePage } from '@/lib/public/resource-page';
import { parsePublicSearch } from '@/lib/public/search';

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const resource = await fetchPublicResource(slug);
    return { title: resource?.name ?? 'Recurso não encontrado' };
  } catch {
    // A página mostra o erro; o título não derruba nada.
    return { title: 'Recurso' };
  }
}

function CapacityIcon({ resource, size }: { resource: ResourceResponse; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      aria-hidden="true"
    >
      <path d={resource.capacity !== null ? PEOPLE_ICON_PATH : RESOURCE_ICON_PATHS.HANGAR} />
    </svg>
  );
}

/**
 * Galeria do recurso (ResourceGallery.dc.html no desktop, tweak `visitante`; MobileResource.dc.html
 * no celular). Página própria, não intercepting route (README, "Decisões e desvios → Web"): um segundo caminho de
 * navegação RSC ficaria sujeito ao travamento de produção documentado. Sem `loading.tsx` no
 * segmento de propósito: com ele a resposta começa a ser transmitida (200) antes do `notFound()`,
 * e um slug desconhecido não sairia como 404 de verdade. Sem cabeçalho nem rodapé
 * públicos (fora do grupo `(home)`): "Fechar" e "Voltar" levam à Home com a busca de origem.
 *
 * Só endpoints públicos (`loadResourcePage`); a sessão só decide o destino do CTA, resolvido aqui
 * por horário com `bookingHref`, e o token nunca desce ao cliente. A seleção de horário é estado
 * do cliente (`TimePicker`), sem `searchParams`: a página não navega para si mesma, então não
 * precisa do `<Suspense key>` do contorno de navegação.
 *
 * Desktop: o painel branco de 1120px, raio 20, sobre o véu rgba(15,27,51,.62) (RG:20-21). Celular: a página
 * inteira branca, carrossel no topo e a barra do CTA fixa no rodapé.
 */
export default async function ResourceGalleryPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const now = new Date();
  const { slug } = await params;
  const search = parsePublicSearch(await searchParams, now);
  const [session, data] = await Promise.all([getSession(), loadResourcePage(slug, search, now)]);
  if (!data) notFound();

  const { resource, photos, date, people } = data;
  const user = session ? toSessionUser(session) : null;
  const audience: GalleryAudience = !user ? 'visitor' : user.role === 'VIEWER' ? 'viewer' : 'staff';
  // Hangar e serviço não têm partySize (mesma regra dos cards da Home).
  const partySize = resource.capacity !== null ? people : null;
  const times = data.times.map((time) => ({
    ...time,
    href: bookingHref(time.slotId, partySize, user),
  }));
  const back = closeHref(date, people);
  const label = photosLabel(resource);
  const capacity = capacityText(resource);
  const compact = compactCapacity(resource);

  return (
    <div className="min-h-dvh bg-surface leading-[normal] text-ink md:bg-gallery-mat">
      <div className="md:flex md:min-h-dvh md:items-start md:justify-center md:bg-ink/62 md:px-6 md:py-10">
        <main
          aria-labelledby="rg-t"
          className="w-full bg-surface md:max-w-[1120px] md:overflow-hidden md:rounded-modal md:shadow-gallery"
        >
          <div className="md:hidden">
            <Carousel photos={photos} label={label} backHref={back} />
          </div>

          <header className="flex items-center justify-between gap-4 px-5 pt-5 md:border-b md:border-border md:px-6 md:py-[18px]">
            <div className="flex min-w-0 flex-1 flex-col gap-1 md:gap-0.5">
              <span className="text-[13px] text-ink-secondary">{locationLine(resource)}</span>
              <div className="flex items-center justify-between gap-2.5 md:flex-wrap md:justify-start md:gap-3">
                <h1 id="rg-t" className="m-0 text-[26px] font-semibold tracking-[-0.02em]">
                  {resource.name}
                </h1>
                {compact && (
                  <span className="inline-flex shrink-0 items-center gap-[5px] rounded-chip bg-navy px-2.5 py-[5px] text-[13px] font-medium text-white md:hidden">
                    <CapacityIcon resource={resource} size={14} />
                    {compact}
                  </span>
                )}
                {capacity && (
                  <span className="hidden items-center gap-1.5 rounded-chip bg-tint px-[11px] py-[5px] text-[14px] font-medium text-navy md:inline-flex">
                    <CapacityIcon resource={resource} size={15} />
                    {capacity}
                  </span>
                )}
              </div>
            </div>
            <Link
              href={back}
              aria-label="Fechar"
              className="hidden size-11 shrink-0 items-center justify-center rounded-full bg-canvas text-ink md:flex"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </Link>
          </header>

          <div className="md:p-6">
            <div className="hidden md:block">
              <Mosaic photos={photos} label={label} />
            </div>
            <div className="flex flex-col gap-[18px] px-5 pt-[18px] pb-6 md:mt-7 md:flex-row md:flex-wrap md:items-start md:gap-8 md:p-0">
              <div className="flex min-w-0 flex-col gap-[18px] md:flex-[3_1_420px] md:gap-[22px]">
                {resource.description && (
                  <p className="m-0 max-w-[64ch] text-[15px] leading-[1.55] text-ink-tertiary md:text-[16px] md:leading-[1.6]">
                    {resource.description}
                  </p>
                )}
                <Amenities amenities={resource.amenities} resource={resource} />
              </div>
              <section
                aria-labelledby="rg-horarios"
                className="flex min-w-0 flex-col gap-2.5 md:flex-[2_1_300px] md:gap-3.5 md:rounded-card md:border md:border-border md:p-5"
              >
                <div className="flex flex-col gap-1">
                  <h2 id="rg-horarios" className="m-0 text-[17px] font-semibold md:text-[18px]">
                    Horários em {formatShortDay(noonInSaoPaulo(date))}
                  </h2>
                  <span className="hidden text-[14px] text-ink-secondary md:block">
                    {usageText(resource)}
                  </span>
                </div>
                <TimePicker times={times} audience={audience} />
              </section>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
