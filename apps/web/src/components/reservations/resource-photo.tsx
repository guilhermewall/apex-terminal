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
  /** Legenda da foto (do manifesto) ou do placeholder (data-picture-slot do protótipo). */
  caption?: string;
  /** Medidas do arquivo, do manifesto (a moldura usa `fill`; servem a quem precisar da proporção). */
  width?: number;
  height?: number;
  /** Miniatura de 16px do manifesto: vira o `placeholder="blur"` do next/image (spec §10.6). */
  blurDataURL?: string;
  /** Crédito da foto (Licença Unsplash), mostrado onde ela aparece sozinha e grande. */
  credit?: { author: string; url: string };
  /** Serviços na capa usam ícone em fundo tint, não foto (design-tokens.md, Imagens). */
  serviceIcon?: ServiceType;
};

export type ResourcePhotoVariant =
  'cover' | 'card' | 'strip' | 'thumb' | 'hero' | 'backdrop' | 'tile' | 'slide' | 'lightbox';

const FRAME: Record<ResourcePhotoVariant, string> = {
  // Capa 16:10 dos cards da Nova reserva.
  cover: 'relative aspect-[16/10] w-full',
  // Capa 4:3 dos cards da Home (Home.dc.html:22 `.ph`, MobileHome.dc.html:18).
  card: 'relative aspect-[4/3] w-full',
  // Faixa do topo do Detalhe: 190px colada nas bordas no mobile, 240px raio 20 no desktop.
  strip: 'relative h-[190px] w-full md:h-[240px] md:rounded-modal',
  // Miniatura da lista de recursos do celular (MobileNew.dc.html:19, `.th`).
  thumb: 'relative size-[88px] shrink-0 rounded-input-mobile',
  // Topo da Nova reserva no celular (MobileNew.dc.html:29), com o card sobreposto em −56px.
  hero: 'relative h-[200px] w-full shrink-0',
  // Foto cheia por trás da faixa da Home (Home.dc.html:53, MobileHome.dc.html:39), sob o véu.
  backdrop: 'absolute inset-0',
  // Galeria: peça do mosaico (enche a célula da grade, ResourceGallery.dc.html:28-32), slide do
  // carrossel do celular (`.cs`, MobileResource.dc.html:18) e foto do lightbox (`.lbph`, ResourceGallery.dc.html:17).
  tile: 'relative size-full',
  slide: 'relative h-full shrink-0 basis-full snap-start',
  lightbox: 'relative size-full',
};

const PLACEHOLDER: Record<ResourcePhotoVariant, string> = {
  cover: 'items-center justify-center p-2 text-center text-[13px]',
  card: 'items-center justify-center p-2.5 text-center text-xs md:p-3 md:text-[13px]',
  // O texto fica acima da área que o cartão sobreposto cobre.
  strip: 'items-center justify-center pb-10 text-sm md:items-start md:pt-[72px] md:pb-0',
  thumb: 'items-center justify-center p-1.5 text-center text-[11px]',
  hero: 'items-center justify-center pb-12 text-sm',
  // Celular: no alto, logo abaixo do cabeçalho (68px + 16px), para nunca encostar no título, que
  // cresce para cima a partir de 140px do fim e pode ter 3 ou 4 linhas. Desktop: centrado.
  backdrop:
    'items-start justify-center px-6 pt-[84px] text-center text-[13px] md:items-center md:px-0 md:pt-0 md:text-sm',
  tile: 'items-center justify-center p-2 text-center text-[13px]',
  slide: 'items-center justify-center p-4 text-center text-[14px]',
  lightbox: 'items-center justify-center text-center text-[15px]',
};

/** Placeholder claro (#DCE5F3) nos cards; escuro (#1B3A6E) na foto cheia sob o véu navy. */
const PLACEHOLDER_TONE: Record<ResourcePhotoVariant, string> = {
  cover: 'bg-photo-placeholder text-photo-placeholder-text',
  card: 'bg-photo-placeholder text-photo-placeholder-text',
  strip: 'bg-photo-placeholder text-photo-placeholder-text',
  thumb: 'bg-photo-placeholder text-photo-placeholder-text',
  hero: 'bg-photo-placeholder text-photo-placeholder-text',
  backdrop: 'bg-photo-placeholder-dark text-photo-placeholder-dark-text',
  tile: 'bg-photo-placeholder text-photo-placeholder-text',
  slide: 'bg-photo-placeholder text-photo-placeholder-text',
  lightbox: 'bg-lightbox-placeholder text-photo-placeholder-dark-text',
};

/**
 * Larguras de exibição por variante, para o next/image escolher o arquivo certo do srcset (Review
 * Focus 5): os cards e as miniaturas nunca baixam a foto de 1600px.
 */
const SIZES: Record<ResourcePhotoVariant, string> = {
  cover: '(min-width: 768px) 320px, 100vw',
  card: '(min-width: 768px) 300px, 244px',
  strip: '(min-width: 768px) 1200px, 100vw',
  thumb: '88px',
  hero: '100vw',
  backdrop: '100vw',
  tile: '(min-width: 768px) 540px, 100vw',
  slide: '100vw',
  lightbox: '100vw',
};

/** Ícone de serviço por variante: 56px traço 1.2 na capa; 40px traço 1.3 na miniatura (MobileNew:112). */
const SERVICE_ICON: Record<ResourcePhotoVariant, { size: number; stroke: number }> = {
  cover: { size: 56, stroke: 1.2 },
  card: { size: 56, stroke: 1.2 },
  strip: { size: 56, stroke: 1.2 },
  thumb: { size: 40, stroke: 1.3 },
  hero: { size: 56, stroke: 1.2 },
  backdrop: { size: 56, stroke: 1.2 },
  tile: { size: 56, stroke: 1.2 },
  slide: { size: 56, stroke: 1.2 },
  lightbox: { size: 56, stroke: 1.2 },
};

/** Fundo por trás da foto enquanto ela carrega. */
const BACKGROUND: Record<ResourcePhotoVariant, string> = {
  cover: 'bg-photo-placeholder',
  card: 'bg-photo-placeholder',
  strip: 'bg-photo-placeholder',
  thumb: 'bg-photo-placeholder',
  hero: 'bg-photo-placeholder',
  backdrop: 'bg-photo-placeholder-dark',
  tile: 'bg-photo-placeholder',
  slide: 'bg-photo-placeholder',
  lightbox: 'bg-lightbox',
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
  const frame = cx('overflow-hidden', FRAME[variant], className);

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
          className={cx('flex size-full', PLACEHOLDER_TONE[variant], PLACEHOLDER[variant])}
        >
          {photo.caption ?? photo.alt}
        </div>
        {children}
      </div>
    );
  }

  return (
    <div className={cx(frame, BACKGROUND[variant])}>
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        sizes={SIZES[variant]}
        priority={priority}
        {...(photo.blurDataURL && { placeholder: 'blur', blurDataURL: photo.blurDataURL })}
        // O lightbox mostra a foto inteira sobre o fundo escuro; o resto recorta para a moldura.
        className={variant === 'lightbox' ? 'object-contain' : 'object-cover'}
      />
      {children}
    </div>
  );
}
