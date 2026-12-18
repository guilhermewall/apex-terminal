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
import { unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import { privateNoStore, publicCache } from '@/lib/api/cache-policy';
import { isApiError } from '@/lib/api/errors';
import { apiFetch } from '@/lib/api/server';
import { saoPauloToday, toLocalDate } from '@/lib/format/datetime';
import { type DaySlots, describeLostSlot, type NewParams } from './new-reservation';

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

export type NewReservationStart = {
  date: LocalDate;
  resourceId?: string;
  slotId?: string;
  /** O horário do link não dá mais (ocupado, começou, removido): banner e nada selecionado. */
  notice?: { title: string; detail: string };
};

/**
 * Ponto de partida da tela a partir da URL. Com `?slotId=` (vindo da Home, do admin ou de um
 * recarregar) o slot é lido em `GET /slots/:id` (público): livre pré-seleciona recurso, dia e
 * horário; senão a tela abre com o aviso e sem seleção. O dia nunca fica antes de hoje.
 */
export async function resolveNewReservation(
  params: NewParams,
  now: Date,
): Promise<NewReservationStart> {
  const today = saoPauloToday(now);
  const notBefore = (date: LocalDate | undefined) => (date && date >= today ? date : today);
  if (!params.slotId) {
    return {
      date: notBefore(params.date),
      ...(params.resourceId && { resourceId: params.resourceId }),
    };
  }
  let slot: PublicSlotResponse | null;
  try {
    slot = await fetchSlot(params.slotId);
  } catch (error) {
    unstable_rethrow(error);
    return {
      date: notBefore(params.date),
      notice: {
        title: 'Não foi possível abrir o horário do link.',
        detail: 'Escolha o horário abaixo.',
      },
    };
  }
  const started = slot !== null && new Date(slot.startsAt).getTime() <= now.getTime();
  if (slot && slot.available && !started) {
    return { date: toLocalDate(slot.startsAt), resourceId: slot.resourceId, slotId: slot.id };
  }
  return {
    date: notBefore(slot ? toLocalDate(slot.startsAt) : params.date),
    notice: describeLostSlot(slot, now, 'link'),
  };
}
