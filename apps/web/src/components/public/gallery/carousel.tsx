'use client';

import Link from 'next/link';
import { type UIEvent, useState } from 'react';
import { ResourcePhoto, type ResourcePhotoData } from '@/components/reservations/resource-photo';
import { cx } from '@/components/ui/cx';
import { dotWindow } from '@/lib/public/gallery';

/**
 * Carrossel do topo no celular (MobileResource.dc.html:22-34, `.car`/`.cs` em 16-18): faixa de 300px com scroll-snap e
 * sem barra, focável (setas do teclado rolam), "Voltar" redondo no canto superior esquerdo,
 * contador "{i} / {n}" no inferior direito e até 5 pontos (o ativo alongado). A foto atual vem da
 * rolagem, como no `onScroll` do script. Sem `priority`: quem pré-carrega a primeira foto é o
 * mosaico, cujo `sizes` (100vw abaixo de md) também serve ao carrossel, e uma só vez.
 */
export function Carousel({
  photos,
  label,
  backHref,
}: {
  photos: readonly ResourcePhotoData[];
  label: string;
  backHref: string;
}) {
  const [index, setIndex] = useState(0);
  const total = photos.length;
  const dots = dotWindow(index, total);

  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    if (el.clientWidth === 0) return;
    const next = Math.min(total - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)));
    if (next !== index) setIndex(next);
  };

  return (
    <div className="relative shrink-0">
      <div
        role="region"
        aria-label={label}
        tabIndex={0}
        onScroll={onScroll}
        className="scrollbar-none flex h-[300px] snap-x snap-mandatory overflow-x-auto focus-visible:-outline-offset-2"
      >
        {photos.map((photo, i) => (
          <ResourcePhoto key={`${i}-${photo.src ?? photo.alt}`} photo={photo} variant="slide" />
        ))}
      </div>
      <Link
        href={backHref}
        aria-label="Voltar"
        className="absolute top-3.5 left-3.5 flex size-11 items-center justify-center rounded-full bg-surface text-ink shadow-photo-button"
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
          <path d="M15 6l-6 6 6 6" />
        </svg>
      </Link>
      {total > 1 && (
        <>
          <span
            aria-live="polite"
            className="absolute right-3.5 bottom-3.5 rounded-chip bg-ink/70 px-2.5 py-[5px] text-[13px] text-white tabular-nums"
          >
            {index + 1} / {total}
          </span>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center gap-1.5"
          >
            {Array.from({ length: dots.count }, (_, k) => (
              <span
                key={k}
                data-carousel-dot
                className={cx(
                  'h-[7px] rounded-chip bg-white transition-[width] duration-200 motion-reduce:transition-none',
                  k === dots.active ? 'w-[18px]' : 'w-[7px] opacity-60',
                )}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
