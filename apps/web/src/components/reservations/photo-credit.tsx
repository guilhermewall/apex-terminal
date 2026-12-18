import { cx } from '@/components/ui/cx';
import type { ResourcePhotoData } from './resource-photo';

/**
 * Crédito discreto da foto, "Foto: {autor} / Unsplash", com link para a página dela (Licença
 * Unsplash; a lista completa fica no CREDITS.md). Só onde uma foto aparece sozinha e grande: o
 * lightbox e o fundo da Home. Sem arquivo (placeholder) ou sem crédito, nada.
 */
export function PhotoCredit({
  photo,
  className,
}: {
  photo: ResourcePhotoData | undefined;
  className?: string;
}) {
  if (!photo?.src || !photo.credit) return null;
  return (
    <p className={cx('m-0 text-xs leading-[1.4]', className)}>
      <a
        href={photo.credit.url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-inherit no-underline hover:underline"
      >
        Foto: {photo.credit.author} / Unsplash<span className="sr-only"> (abre em nova aba)</span>
      </a>
    </p>
  );
}
