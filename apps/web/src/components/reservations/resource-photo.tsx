import Image from 'next/image';
import type { ReactNode } from 'react';
import { cx } from '@/components/ui/cx';
import { ResourceIcon, type ServiceType } from './resource-icon';

/**
 * Foto já resolvida no servidor por `resolveResourcePhoto` (lib/resources/photo.ts): a existência
 * do arquivo em public/ é checada com fs lá, e este componente só apresenta. Por isso também serve
 * dentro de Client Components, que recebem o objeto por props.
 */
export type ResourcePhotoData = {
  src: string | null;
  alt: string;
  /** Legenda do placeholder (data-picture-slot do protótipo) enquanto a foto não existe. */
  caption?: string;
  /** Serviços na capa usam ícone em fundo tint, não foto (design-tokens.md, Imagens). */
  serviceIcon?: ServiceType;
};

export type ResourcePhotoVariant = 'cover' | 'strip' | 'thumb' | 'hero';

const FRAME: Record<ResourcePhotoVariant, string> = {
  // Capa 16:10 dos cards da Nova reserva.
  cover: 'aspect-[16/10] w-full',
  // Faixa do topo do Detalhe: 190px colada nas bordas no mobile, 240px raio 20 no desktop.
  strip: 'h-[190px] w-full md:h-[240px] md:rounded-modal',
  // Miniatura da lista de recursos do celular (MobileNew.dc.html:19, `.th`).
  thumb: 'size-[88px] shrink-0 rounded-input-mobile',
  // Topo da Nova reserva no celular (MobileNew.dc.html:29), com o card sobreposto em −56px.
  hero: 'h-[200px] w-full shrink-0',
};

const PLACEHOLDER: Record<ResourcePhotoVariant, string> = {
  cover: 'items-center justify-center p-2 text-center text-[13px]',
  // O texto fica acima da área que o cartão sobreposto cobre.
  strip: 'items-center justify-center pb-10 text-sm md:items-start md:pt-[72px] md:pb-0',
  thumb: 'items-center justify-center p-1.5 text-center text-[11px]',
  hero: 'items-center justify-center pb-12 text-sm',
};

const SIZES: Record<ResourcePhotoVariant, string> = {
  cover: '(min-width: 768px) 320px, 100vw',
  strip: '(min-width: 768px) 1200px, 100vw',
  thumb: '88px',
  hero: '100vw',
};

/** Ícone de serviço por variante: 56px traço 1.2 na capa; 40px traço 1.3 na miniatura (MobileNew:112). */
const SERVICE_ICON: Record<ResourcePhotoVariant, { size: number; stroke: number }> = {
  cover: { size: 56, stroke: 1.2 },
  strip: { size: 56, stroke: 1.2 },
  thumb: { size: 40, stroke: 1.3 },
  hero: { size: 56, stroke: 1.2 },
};

export function ResourcePhoto({
  photo,
  variant,
  priority = false,
  className,
  children,
}: {
  photo: ResourcePhotoData;
  variant: ResourcePhotoVariant;
  priority?: boolean;
  className?: string;
  /** Sobreposições posicionadas pelo chamador (ex.: CapacityChip em absolute left-2.5 top-2.5). */
  children?: ReactNode;
}) {
  const frame = cx('relative overflow-hidden', FRAME[variant], className);

  if (photo.serviceIcon) {
    return (
      <div
        data-service-icon={photo.serviceIcon}
        className={cx(frame, 'flex items-center justify-center bg-tint text-navy')}
      >
        <ResourceIcon
          type={photo.serviceIcon}
          size={SERVICE_ICON[variant].size}
          strokeWidth={SERVICE_ICON[variant].stroke}
        />
        {children}
      </div>
    );
  }

  if (!photo.src) {
    return (
      <div className={frame}>
        <div
          data-picture-slot
          className={cx(
            'flex size-full bg-photo-placeholder text-photo-placeholder-text',
            PLACEHOLDER[variant],
          )}
        >
          {photo.caption ?? photo.alt}
        </div>
        {children}
      </div>
    );
  }

  return (
    <div className={cx(frame, 'bg-photo-placeholder')}>
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        sizes={SIZES[variant]}
        priority={priority}
        className="object-cover"
      />
      {children}
    </div>
  );
}
