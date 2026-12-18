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

export type ResourcePhotoVariant = 'cover' | 'strip';

const FRAME: Record<ResourcePhotoVariant, string> = {
  // Capa 16:10 dos cards da Nova reserva.
  cover: 'aspect-[16/10] w-full',
  // Faixa do topo do Detalhe: 190px colada nas bordas no mobile, 240px raio 20 no desktop.
  strip: 'h-[190px] w-full md:h-[240px] md:rounded-modal',
};

const PLACEHOLDER: Record<ResourcePhotoVariant, string> = {
  cover: 'items-center justify-center p-2 text-center text-[13px]',
  // O texto fica acima da área que o cartão sobreposto cobre.
  strip: 'items-center justify-center pb-10 text-sm md:items-start md:pt-[72px] md:pb-0',
};

const SIZES: Record<ResourcePhotoVariant, string> = {
  cover: '(min-width: 768px) 320px, 100vw',
  strip: '(min-width: 768px) 1200px, 100vw',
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
        <ResourceIcon type={photo.serviceIcon} size={56} strokeWidth={1.2} />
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
