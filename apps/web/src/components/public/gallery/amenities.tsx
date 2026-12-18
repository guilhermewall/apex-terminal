import type { ResourceResponse } from '@apex/contracts';
import { capacityText } from '@/components/reservations/capacity-chip';
import { RESOURCE_ICON_PATHS } from '@/components/reservations/resource-icon';

type IconKey = 'wifi' | 'cup' | 'screen' | 'house' | 'car' | 'people' | 'hangar' | 'check';

/** Traços dos ícones de ResourceGallery.dc.html:43-48; `check` é o neutro (sem par no protótipo). */
const ICON_PATHS: Record<IconKey, string> = {
  wifi: 'M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01M2 9a15 15 0 0 1 20 0',
  cup: 'M17 8h1a3 3 0 0 1 0 6h-1M3 8h14v7a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM7 2v3M11 2v3',
  screen: 'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8 20h8M12 16v4',
  house: 'M4 21V9l8-6 8 6v12M9 21v-6h6v6',
  car: 'M3 13h2l2-5h10l2 5h2M5 13v5h2v-2h10v2h2v-5M7 13h10',
  people:
    'M17 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM21 20v-2a4 4 0 0 0-3-3.9M16 2.1a4 4 0 0 1 0 7.8',
  hangar: RESOURCE_ICON_PATHS.HANGAR,
  check: 'M20 6 9 17l-5-5',
};

const RULES: readonly [RegExp, IconKey][] = [
  [/wi-?fi/, 'wifi'],
  [/cafe|bar\b|restaurante|petisco|cardapio|refeic|bebida/, 'cup'],
  [/reuniao|tela/, 'screen'],
  [/banheiro|chuveiro/, 'house'],
  [/carro|veiculo|embarque|aeronave|patio/, 'car'],
];

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Ícone de uma comodidade pelo texto (a API só manda o texto). */
export function amenityIcon(amenity: string): IconKey {
  const text = fold(amenity);
  return RULES.find(([pattern]) => pattern.test(text))?.[1] ?? 'check';
}

function Icon({ name }: { name: IconKey }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth="1.7"
      aria-hidden="true"
      className="shrink-0 stroke-navy"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

/**
 * Comodidades. Desktop (ResourceGallery.dc.html:40-50): título "Comodidades" e lista em duas
 * colunas com ícone navy, com a capacidade como um dos itens ("Até 12 pessoas", como no
 * protótipo). Celular (MobileResource.dc.html:48-53): chips tint, sem a capacidade, que já está
 * no chip do título.
 */
export function Amenities({
  amenities,
  resource,
}: {
  amenities: readonly string[];
  resource: Pick<ResourceResponse, 'type' | 'capacity' | 'capacityLabel'>;
}) {
  const capacity = capacityText(resource);
  if (amenities.length === 0 && !capacity) return null;
  return (
    <>
      <div className="hidden md:flex md:flex-col md:gap-3">
        <h2 className="m-0 text-[18px] font-semibold">Comodidades</h2>
        <ul className="m-0 grid list-none grid-cols-2 gap-x-6 gap-y-3 p-0 text-[15px]">
          {amenities.map((amenity) => (
            <li key={amenity} className="flex items-center gap-2.5">
              <Icon name={amenityIcon(amenity)} />
              {amenity}
            </li>
          ))}
          {capacity && (
            <li className="flex items-center gap-2.5">
              <Icon name={resource.capacity !== null ? 'people' : 'hangar'} />
              {capacity}
            </li>
          )}
        </ul>
      </div>
      {amenities.length > 0 && (
        <ul
          aria-label="Comodidades"
          className="m-0 flex list-none flex-wrap gap-2 p-0 text-[13px] md:hidden"
        >
          {amenities.map((amenity) => (
            <li key={amenity} className="rounded-chip bg-tint px-3 py-[7px] text-navy">
              {amenity}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
