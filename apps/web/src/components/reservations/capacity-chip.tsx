import type { ResourceResponse } from '@apex/contracts';
import { Chip } from '@/components/ui/chip';

/** Ícone de pessoas do protótipo (14px, traço 1.9). */
function PeopleIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      aria-hidden="true"
    >
      <path d="M17 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM21 20v-2a4 4 0 0 0-3-3.9M16 2.1a4 4 0 0 1 0 7.8" />
    </svg>
  );
}

/** "Até 12 pessoas", "1 aeronave" (hangar) ou null (serviço não conta pessoas). */
export function capacityText({
  capacity,
  capacityLabel,
}: Pick<ResourceResponse, 'capacity' | 'capacityLabel'>): string | null {
  if (capacity !== null) return `Até ${capacity} ${capacity === 1 ? 'pessoa' : 'pessoas'}`;
  return capacityLabel;
}

/**
 * Chip de capacidade (v3). `photo`: sobre a capa, canto superior esquerdo (NewReservation.dc.html);
 * `tint`: no card do recurso no mobile (MobileNew.dc.html). Serviço: não renderiza.
 */
export function CapacityChip({
  capacity,
  variant = 'photo',
  className,
}: {
  capacity: Pick<ResourceResponse, 'capacity' | 'capacityLabel'>;
  variant?: 'photo' | 'tint';
  className?: string;
}) {
  const text = capacityText(capacity);
  if (!text) return null;
  return (
    <Chip variant={variant} icon={<PeopleIcon />} className={className}>
      {text}
    </Chip>
  );
}
