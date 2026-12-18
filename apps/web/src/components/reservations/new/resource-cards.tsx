import type { ResourceResponse } from '@apex/contracts';
import { CapacityChip } from '@/components/reservations/capacity-chip';
import { ResourcePhoto, type ResourcePhotoData } from '@/components/reservations/resource-photo';
import { cx } from '@/components/ui/cx';

export type Availability = { text: string; tone: 'ok' | 'bad' | 'muted'; dim?: boolean };

const TONE: Record<Availability['tone'], string> = {
  ok: 'text-status-checked-in-fg',
  bad: 'text-error',
  muted: 'text-ink-secondary',
};

type CardProps = {
  resource: ResourceResponse;
  photo: ResourcePhotoData;
  subtitle: string;
  availability: Availability;
  selected: boolean;
  onSelect: () => void;
};

/**
 * Card do recurso no desktop (NewReservation.dc.html:17-18,65-104): capa 16:10 (serviço: ícone em
 * fundo tint) com o chip de capacidade, e 14/16/16 de respiro com tipo e local 13px, nome 17px 600
 * e a disponibilidade 14px. No protótipo o card leva à Galeria (Plano 3); aqui ele escolhe o
 * recurso, então é um botão com `aria-pressed`, e o escolhido ganha o contorno navy de 2px.
 * Quem não comporta o grupo esmaece (.6) e diz "Pequena para N pessoas".
 */
export function DesktopResourceCard({
  resource,
  photo,
  subtitle,
  availability,
  selected,
  onSelect,
}: CardProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cx(
        'flex cursor-pointer flex-col overflow-hidden rounded-card border bg-surface p-0 text-left text-ink transition-[border-color,box-shadow]',
        selected
          ? 'border-navy ring-1 ring-navy'
          : 'border-border hover:border-border-hover hover:shadow-card-hover',
        availability.dim && 'opacity-60',
      )}
    >
      <ResourcePhoto photo={photo} variant="cover">
        <CapacityChip capacity={resource} className="absolute top-2.5 left-2.5" />
      </ResourcePhoto>
      <span className="flex flex-col gap-1 px-4 pt-3.5 pb-4">
        <span className="text-[13px] text-ink-secondary">{subtitle}</span>
        <span className="text-[17px] font-semibold">{resource.name}</span>
        <span className={cx('text-sm', TONE[availability.tone])}>{availability.text}</span>
      </span>
    </button>
  );
}

/**
 * Linha da lista de recursos do celular (MobileNew.dc.html:18-19,95-118): miniatura 88px raio 12,
 * 14px entre ela e o texto, 10px de respiro, raio 16 e a sombra de 1px da listagem.
 */
export function MobileResourceCard({
  resource,
  photo,
  subtitle,
  availability,
  selected,
  onSelect,
}: CardProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cx(
        'flex w-full cursor-pointer items-center gap-3.5 rounded-card border-0 bg-surface p-2.5 text-left text-ink shadow-list-card',
        selected && 'ring-2 ring-navy',
        availability.dim && 'opacity-60',
      )}
    >
      <ResourcePhoto photo={photo} variant="thumb" />
      <span className="flex min-w-0 flex-col gap-[3px]">
        <span className="text-xs text-ink-secondary">{subtitle}</span>
        <span className="text-base font-semibold">{resource.name}</span>
        <span className={cx('text-[13px]', TONE[availability.tone])}>{availability.text}</span>
      </span>
    </button>
  );
}
