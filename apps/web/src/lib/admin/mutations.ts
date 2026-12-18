import {
  createSlotBody,
  type CreateSlotBody,
  type LocalDate,
  localDate,
  type ResourceType,
  uuid,
} from '@apex/contracts';
import { saoPauloInstant } from '@/lib/format/datetime';
import type { DetailBanner } from '@/lib/reservations/detail';
import { resourceArticle, resourceOf } from '@/lib/reservations/new-reservation';
import type { ProposalCheck, ProposalReason } from './board';
import { timeToMinutes } from './board-query';

/**
 * Textos e leitura dos formulários das mutações do painel do admin (Tarefa 8). Puro: roda no
 * navegador (o formulário de novo slot valida ao digitar) e no servidor (as rotas do BFF conferem o que
 * chegou antes de chamar a API, que continua sendo quem decide).
 */

/** Frases por motivo de `validateProposal`. As duas primeiras são literais do protótipo (:274). */
const REASON_MESSAGE: Record<Exclude<ProposalReason, 'OVERLAP'>, string> = {
  END_NOT_AFTER_START: 'O fim precisa ser depois do início.',
  // Sem texto no protótipo: curtos, no mesmo tom.
  INVALID_TIME: 'Preencha o início e o fim do horário.',
  UNKNOWN_RESOURCE: 'Escolha um recurso da lista.',
  IN_PAST: 'Este horário já passou. Escolha um início depois de agora.',
};

/** A mensagem do erro do novo slot (AdminSlots.dc.html:274; Mobile :228). Null quando vale. */
export function proposalMessage(check: ProposalCheck): string | null {
  if (check.ok) return null;
  if (check.reason === 'OVERLAP') {
    const { resourceName, resourceType, clash } = check;
    return `${resourceArticle(resourceType)} ${resourceName} já tem um slot das ${clash.start} às ${clash.end} que sobrepõe este horário.`;
  }
  return REASON_MESSAGE[check.reason];
}

/** Linha verde do formulário válido (AdminSlots.dc.html:140; Mobile :93). */
export const FREE_TIME_MESSAGE = (start: string, end: string) =>
  `Horário livre neste recurso: ${start} às ${end}.`;

/** Nota verde depois de remover (AdminSlots.dc.html:328; Mobile :213, :274). */
export function removedNotice(slot: {
  start: string;
  end: string;
  resourceName: string;
  resourceType: ResourceType;
}): string {
  return `Slot das ${slot.start} às ${slot.end} removido ${resourceOf(slot.resourceType)} ${slot.resourceName}.`;
}

/** Banner da remoção recusada pela API (SLOT_HAS_RESERVATIONS): o tweak `removerFalha` (:164). */
export const REMOVE_BLOCKED = 'Este slot tem reservas ativas e não pode ser removido.';

const INVALID_DATE = 'Escolha uma data válida.';
const STALE_TARGET = 'Não encontramos este slot. Atualize o mapa e tente de novo.';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const text = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === 'string' ? value.trim() : '';
};
const isDate = (value: string): value is LocalDate => localDate.safeParse(value).success;
const isUuid = (value: string) => uuid.safeParse(value).success;

type Invalid = { ok: false; message: string };

export type CreateSlotInput =
  | {
      ok: true;
      date: LocalDate;
      selection: { kind: 'new'; resourceId: string; start: string; end: string };
      body: CreateSlotBody;
    }
  | Invalid;

/**
 * Campos do formulário de novo slot → corpo de `POST /slots` (validado por `createSlotBody`). Os
 * horários são HH:MM do dia em São Paulo; `saoPauloInstant` os converte (23:59 vira 02:59Z do dia
 * seguinte). As mensagens são as mesmas da validação ao digitar.
 */
export function readCreateSlot(data: FormData): CreateSlotInput {
  const date = text(data, 'date');
  const resourceId = text(data, 'resourceId');
  const start = text(data, 'start');
  const end = text(data, 'end');
  if (!isDate(date)) return { ok: false, message: INVALID_DATE };
  if (!isUuid(resourceId)) return { ok: false, message: REASON_MESSAGE.UNKNOWN_RESOURCE };
  if (!TIME.test(start) || !TIME.test(end)) {
    return { ok: false, message: REASON_MESSAGE.INVALID_TIME };
  }
  if (timeToMinutes(end) <= timeToMinutes(start)) {
    return { ok: false, message: REASON_MESSAGE.END_NOT_AFTER_START };
  }
  const body = createSlotBody.safeParse({
    resourceId,
    startsAt: saoPauloInstant(date, start),
    endsAt: saoPauloInstant(date, end),
  });
  if (!body.success) return { ok: false, message: body.error.issues[0]?.message ?? INVALID_DATE };
  return { ok: true, date, selection: { kind: 'new', resourceId, start, end }, body: body.data };
}

export type SlotTarget =
  | {
      ok: true;
      date: LocalDate;
      slotId: string;
      resourceId: string;
      start: string;
      end: string;
    }
  | Invalid;

/** Campos escondidos do "Remover slot": o slot e o que o painel de novo slot reabre depois. */
export function readSlotTarget(data: FormData): SlotTarget {
  const date = text(data, 'date');
  const slotId = text(data, 'slotId');
  const resourceId = text(data, 'resourceId');
  const start = text(data, 'start');
  const end = text(data, 'end');
  if (!isDate(date) || !isUuid(slotId) || !isUuid(resourceId)) {
    return { ok: false, message: STALE_TARGET };
  }
  if (!TIME.test(start) || !TIME.test(end)) return { ok: false, message: STALE_TARGET };
  return { ok: true, date, slotId, resourceId, start, end };
}

export type ReservationTarget =
  { ok: true; date: LocalDate; slotId: string; reservationId: string } | Invalid;

/** Campos escondidos de Confirmar, "Fazer check-in" e "Concluir atendimento". */
export function readReservationTarget(data: FormData): ReservationTarget {
  const date = text(data, 'date');
  const slotId = text(data, 'slotId');
  const reservationId = text(data, 'reservationId');
  if (!isDate(date) || !isUuid(slotId) || !isUuid(reservationId)) {
    return { ok: false, message: STALE_TARGET };
  }
  return { ok: true, date, slotId, reservationId };
}

/**
 * Resposta das rotas do BFF do painel (Ruling R14, JSON). O sucesso que muda de painel (criar,
 * remover, confirmar) volta com `href`, o estado novo (com o aviso efêmero `?note=`), e o cliente
 * navega para ele com `router.replace`. `refresh`: a API
 * recusou por algo que mudou (409/422/404) e a página foi relida junto; `code`: o código do
 * catálogo, para o formulário trocar a mensagem genérica pela frase do protótipo. Numa falha,
 * `href` e `feedbackKey` levam o painel a outra seleção e prendem o banner a ela (o slot que
 * sumiu vira o novo slot no lugar dele; a janela sugerida enviada vira a seleção da URL).
 */
export type AdminActionResult = {
  ok: boolean;
  banner?: DetailBanner;
  refresh?: boolean;
  code?: string;
  href?: string;
  feedbackKey?: string;
  /** Sessão acabou: o login "expirado" voltando ao painel, para o cliente navegar. */
  login?: string;
};

/** Detalhe do banner quando o mapa é relido depois de uma recusa (o do Detalhe fala da reserva). */
export const MAP_REFRESHED = 'O mapa já mostra a situação atual.';
