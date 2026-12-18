'use client';

import * as RadixDialog from '@radix-ui/react-dialog';
import { type KeyboardEvent, useRef } from 'react';
import { PhotoCredit } from '@/components/reservations/photo-credit';
import { ResourcePhoto, type ResourcePhotoData } from '@/components/reservations/resource-photo';

function Chevron({ d }: { d: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const ARROW =
  'flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/30 bg-transparent text-white';

/**
 * Lightbox escuro da galeria (ResourceGallery.dc.html:63-87, `.lbph` em 17): tela cheia #0A1428, "Fechar fotos"
 * à esquerda, contador "{i} / {n}" ao centro (`aria-live`), setas "Foto anterior" e "Próxima
 * foto" que circulam, e a trilha de fotos que desliza (`transform .3s ease`, parada com
 * prefers-reduced-motion). As setas do teclado também navegam. Embaixo, o crédito da foto atual.
 *
 * Sobre o Dialog do Radix direto, não sobre o `Dialog` de components/ui: aquele desenha o modal
 * de 480px e a folha do celular; aqui o conteúdo é a tela inteira. O Radix dá o foco preso e o
 * Esc; a volta do foco para quem abriu (a foto clicada ou "Ver todas") é guardada ao abrir.
 * Controlado por `index` (`null` = fechado).
 */
export function Lightbox({
  photos,
  label,
  index,
  onIndexChange,
}: {
  photos: readonly ResourcePhotoData[];
  label: string;
  index: number | null;
  onIndexChange: (index: number | null) => void;
}) {
  // O Dialog do Radix devolve o foco ao seu Trigger; aqui quem abre é a foto clicada ou "Ver
  // todas" (sem Trigger), então guardamos quem tinha o foco ao abrir e devolvemos a ele.
  const opener = useRef<HTMLElement | null>(null);
  const total = photos.length;
  const current = index ?? 0;
  const go = (step: number) => onIndexChange((current + step + total) % total);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') go(1);
    else if (event.key === 'ArrowLeft') go(-1);
    else return;
    event.preventDefault();
  };

  return (
    <RadixDialog.Root
      open={index !== null && total > 0}
      onOpenChange={(open) => {
        if (!open) onIndexChange(null);
      }}
    >
      <RadixDialog.Portal>
        <RadixDialog.Content
          aria-describedby={undefined}
          onKeyDown={onKeyDown}
          onOpenAutoFocus={() => {
            opener.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
          className="fixed inset-0 z-50 flex flex-col bg-lightbox text-white"
        >
          <RadixDialog.Title className="sr-only">{label}</RadixDialog.Title>
          <div className="flex items-center justify-between px-6 py-4">
            <RadixDialog.Close
              aria-label="Fechar fotos"
              className="flex size-11 cursor-pointer items-center justify-center rounded-full border-0 bg-white/10 text-white"
            >
              <Chevron d="M6 6l12 12M18 6L6 18" />
            </RadixDialog.Close>
            <span aria-live="polite" className="text-[15px] tabular-nums">
              {current + 1} / {total}
            </span>
            <span aria-hidden="true" className="w-11" />
          </div>
          <div className="flex min-h-0 flex-1 items-center gap-4 px-6 pb-10">
            <button
              type="button"
              aria-label="Foto anterior"
              onClick={() => go(-1)}
              className={ARROW}
            >
              <Chevron d="M15 6l-6 6 6 6" />
            </button>
            <div className="h-full min-w-0 flex-1 overflow-hidden rounded-button">
              <div
                data-lightbox-track
                className="flex h-full transition-transform duration-300 ease-[ease] motion-reduce:transition-none"
                style={{ transform: `translateX(-${current * 100}%)` }}
              >
                {photos.map((photo, i) => (
                  <div
                    key={`${i}-${photo.src ?? photo.alt}`}
                    data-lightbox-slide
                    aria-hidden={i === current ? undefined : true}
                    className="h-full shrink-0 basis-full"
                  >
                    <ResourcePhoto photo={photo} variant="lightbox" />
                  </div>
                ))}
              </div>
            </div>
            <button type="button" aria-label="Próxima foto" onClick={() => go(1)} className={ARROW}>
              <Chevron d="M9 6l6 6-6 6" />
            </button>
          </div>
          {/* Crédito da foto atual, no respiro de 40px abaixo dela. */}
          <PhotoCredit
            photo={photos[current]}
            className="absolute inset-x-0 bottom-3 text-center text-white/60"
          />
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
