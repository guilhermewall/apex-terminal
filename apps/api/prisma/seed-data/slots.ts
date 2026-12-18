import type { ResourceType } from '@apex/contracts';
import { addDays, saoPauloInstant } from '@/core/time/sao-paulo-day';
import { deterministicUuid } from './ids';
import type { SeedResource } from './resources';

export interface SeedSlot {
  id: string;
  resourceSlug: string;
  startsAt: Date;
  endsAt: Date;
}

const MIN = 60_000;

/** Dias cobertos, relativos a D (hoje em Brasília): de D-2 a D+7. */
export const FIRST_DAY_OFFSET = -2;
export const LAST_DAY_OFFSET = 7;

/** Hora de início (hora, minuto) e duração em minutos de cada tipo de recurso. Amostra, não a grade inteira. */
const PATTERNS: Record<ResourceType, { starts: [number, number][]; minutes: number }> = {
  // De 1 em 1 h, entre 06:00 e 23:00 (aqui 8 por dia).
  VIP_LOUNGE: { starts: [7, 9, 11, 13, 15, 17, 19, 21].map((h) => [h, 0]), minutes: 60 },
  GATE: { starts: [7, 9, 11, 13, 15, 17, 19, 21].map((h) => [h, 0]), minutes: 60 },
  // Blocos de 2 h.
  HANGAR: { starts: [6, 8, 10, 12, 14, 17, 19, 21].map((h) => [h, 0]), minutes: 120 },
  // Serviços de 30 min.
  FUEL: {
    starts: [
      [6, 0],
      [8, 30],
      [10, 0],
      [11, 30],
      [14, 0],
      [16, 30],
      [19, 0],
      [22, 30],
    ],
    minutes: 30,
  },
  CATERING: {
    starts: [
      [6, 0],
      [8, 30],
      [10, 0],
      [11, 30],
      [14, 0],
      [16, 30],
      [19, 0],
      [22, 30],
    ],
    minutes: 30,
  },
  HANDLING: {
    starts: [
      [6, 0],
      [8, 30],
      [10, 0],
      [11, 30],
      [14, 0],
      [16, 30],
      [19, 0],
      [22, 30],
    ],
    minutes: 30,
  },
};

export const slotId = (resourceSlug: string, startsAt: Date): string =>
  deterministicUuid(`slot:${resourceSlug}:${startsAt.toISOString()}`);

export function makeSeedSlot(resourceSlug: string, startsAt: Date, endsAt: Date): SeedSlot {
  return { id: slotId(resourceSlug, startsAt), resourceSlug, startsAt, endsAt };
}

const overlaps = (a: SeedSlot, b: SeedSlot): boolean =>
  a.startsAt < b.endsAt && b.startsAt < a.endsAt;

/**
 * Grade de slots de D-2 a D+7 (uns 8 por recurso por dia, todos entre 06:00 e 23:00 de Brasília).
 * `extras` são os slots de cenário fora da grade (relativos ao "agora", como o que começa em
 * now+2h40): entram na lista e levam embora os slots da grade que os sobrepõem, porque a
 * exclusion constraint do banco (R10) não aceita dois slots sobrepostos no mesmo recurso.
 */
export function buildSlots(
  resources: readonly SeedResource[],
  today: string,
  extras: readonly SeedSlot[],
): SeedSlot[] {
  const slots: SeedSlot[] = [...extras];
  for (const resource of resources) {
    const pattern = PATTERNS[resource.type];
    const blockers = extras.filter((e) => e.resourceSlug === resource.slug);
    for (let offset = FIRST_DAY_OFFSET; offset <= LAST_DAY_OFFSET; offset += 1) {
      const date = addDays(today, offset);
      for (const [hour, minute] of pattern.starts) {
        const startsAt = saoPauloInstant(date, hour, minute);
        const slot = makeSeedSlot(
          resource.slug,
          startsAt,
          new Date(startsAt.getTime() + pattern.minutes * MIN),
        );
        if (!blockers.some((b) => overlaps(slot, b))) slots.push(slot);
      }
    }
  }
  return slots;
}
