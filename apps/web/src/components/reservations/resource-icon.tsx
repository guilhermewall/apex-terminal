import type { ResourceType } from '@apex/contracts';

/** Ícone de pessoas (capacidade), o mesmo em todo o protótipo (chip, cards, galeria). */
export const PEOPLE_ICON_PATH =
  'M17 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM21 20v-2a4 4 0 0 0-3-3.9M16 2.1a4 4 0 0 1 0 7.8';

/** Ícones por tipo de recurso, traçados do protótipo (Reservations.dc.html, ICON). */
export const RESOURCE_ICON_PATHS: Record<ResourceType, string> = {
  VIP_LOUNGE:
    'M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2zM5 18v2M19 18v2',
  GATE: 'M5 21V5a2 2 0 0 1 2-2h7l4 4v14M3 21h18M14 3v4h4M10 12h2',
  HANGAR: 'M2 20V10l10-6 10 6v10M6 20v-6h12v6M2 20h20',
  FUEL: 'M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h14M5 10h10M15 8l3 3v6a1.5 1.5 0 0 0 3 0V9l-3-3',
  CATERING: 'M3 17h18M5 17a7 7 0 0 1 14 0M12 8V6M10 6h4M2 20h20',
  HANDLING:
    'M7 7h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM9 7V4h6v3M9 20v1M15 20v1',
};

export const SERVICE_TYPES = [
  'FUEL',
  'CATERING',
  'HANDLING',
] as const satisfies readonly ResourceType[];
export type ServiceType = (typeof SERVICE_TYPES)[number];

export function isServiceType(type: ResourceType): type is ServiceType {
  return (SERVICE_TYPES as readonly ResourceType[]).includes(type);
}

export function ResourceIcon({
  type,
  size = 20,
  strokeWidth = 1.7,
  className,
}: {
  type: ResourceType;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={RESOURCE_ICON_PATHS[type]} />
    </svg>
  );
}
