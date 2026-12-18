import 'server-only';
import {
  type LocalDate,
  type listSlotsQuery,
  type PublicSlotResponse,
  publicSlotResponse,
  type ResourceResponse,
  resourceResponse,
  slotResponse,
} from '@apex/contracts';
import { z } from 'zod';
import { privateNoStore, publicCache } from '@/lib/api/cache-policy';
import { isApiError } from '@/lib/api/errors';
import { apiFetch } from '@/lib/api/server';
import type { DaySlots } from './new-reservation';

/**
 * Leituras públicas da Nova reserva, sem token (recursos e slots não têm dado de reserva além do
 * `available`). No render vão para o Data Cache compartilhado com tags, revalidadas pelas
 * mutações; depois de um 409 a action lê `fresh` (sem cache), porque precisa do estado de agora.
 */
type Freshness = { fresh?: boolean };

const cacheFor = (tags: string[], { fresh = false }: Freshness) =>
  fresh ? privateNoStore() : publicCache(tags);

export async function fetchResources(): Promise<ResourceResponse[]> {
  return apiFetch('/resources', {
    schema: z.array(resourceResponse),
    ...publicCache(['resources']),
  });
}

/** Horários do dia, inclusive os ocupados (`available: false`), sem os que já começaram. */
export async function fetchDaySlots(
  date: LocalDate,
  now: Date,
  freshness: Freshness = {},
): Promise<DaySlots> {
  const query: z.input<typeof listSlotsQuery> = { date, availability: 'all' };
  const search = new URLSearchParams(query as Record<string, string>);
  const slots = await apiFetch(`/slots?${search.toString()}`, {
    schema: z.array(slotResponse),
    ...cacheFor(['slots'], freshness),
  });
  return {
    date,
    // O cache público vale 60 s: um horário pode ter começado nesse meio-tempo.
    slots: slots.filter((slot) => new Date(slot.startsAt).getTime() > now.getTime()),
    fetchedAt: now.toISOString(),
  };
}

/** `GET /slots/:id`. null quando a API diz que não existe (removido, desconhecido ou id inválido). */
export async function fetchSlot(
  id: string,
  freshness: Freshness = {},
): Promise<PublicSlotResponse | null> {
  try {
    return await apiFetch(`/slots/${encodeURIComponent(id)}`, {
      schema: publicSlotResponse,
      ...cacheFor(['slots'], freshness),
    });
  } catch (error) {
    if (isApiError(error) && (error.status === 404 || error.code === 'VALIDATION_ERROR')) {
      return null;
    }
    throw error;
  }
}
