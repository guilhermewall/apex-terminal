'use client';

import { useState } from 'react';
import { ResourcePhoto, type ResourcePhotoData } from '@/components/reservations/resource-photo';
import { cx } from '@/components/ui/cx';
import { MOSAIC_MAX, type MosaicTile, mosaicTiles } from '@/lib/public/gallery';
import { Lightbox } from './lightbox';

// Classes literais (o Tailwind só gera o que acha escrito no código).
const COLS: Record<MosaicTile['cols'], string> = {
  1: 'col-span-1',
  2: 'col-span-2',
  4: 'col-span-4',
};
const ROWS: Record<MosaicTile['rows'], string> = { 1: 'row-span-1', 2: 'row-span-2' };

/**
 * Mosaico do desktop (ResourceGallery.dc.html:27-34, `.ph` em 16): grade de 4 colunas e 2
 * linhas de 190px, gap 8, raio 14. Até 5 fotos (1 grande e 4 pequenas); com menos, as peças
 * crescem sem deixar buraco (`mosaicTiles`). Cada foto é um botão que abre o lightbox nela; com
 * mais de 5, o botão "Ver todas as N fotos" (canto inferior direito) abre na primeira. A
 * primeira foto leva `priority` (o carrossel do celular não: um pré-carregamento só).
 */
export function Mosaic({ photos, label }: { photos: readonly ResourcePhotoData[]; label: string }) {
  const [index, setIndex] = useState<number | null>(null);
  const tiles = mosaicTiles(photos.length);

  return (
    <div className="relative grid grid-cols-4 grid-rows-[repeat(2,190px)] gap-2 overflow-hidden rounded-mosaic">
      {tiles.map((tile, i) => {
        const photo = photos[i]!;
        return (
          <button
            key={`${i}-${photo.src ?? photo.alt}`}
            type="button"
            aria-label={`Ampliar ${photo.alt}`}
            onClick={() => setIndex(i)}
            className={cx(
              'relative min-h-0 cursor-zoom-in overflow-hidden border-0 bg-transparent p-0 focus-visible:-outline-offset-2',
              COLS[tile.cols],
              ROWS[tile.rows],
            )}
          >
            <ResourcePhoto photo={photo} variant="tile" priority={i === 0} />
          </button>
        );
      })}
      {photos.length > MOSAIC_MAX && (
        <button
          type="button"
          onClick={() => setIndex(0)}
          className="absolute right-4 bottom-4 inline-flex h-10 cursor-pointer items-center gap-2 rounded-input border border-ink bg-surface px-4 text-[14px] font-medium text-ink"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
            <rect x="14" y="14" width="7" height="7" rx="1" />
          </svg>
          Ver todas as {photos.length} fotos
        </button>
      )}
      <Lightbox photos={photos} label={label} index={index} onIndexChange={setIndex} />
    </div>
  );
}
