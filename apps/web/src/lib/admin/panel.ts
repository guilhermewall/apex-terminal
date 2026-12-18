import type {
  LocalDate,
  ReservationResponse,
  ResourceResponse,
  ResourceType,
  SlotBoardResponse,
} from '@apex/contracts';
import { capacityText } from '@/components/reservations/capacity-chip';
import {
  formatDateTime,
  formatDayCompact,
  formatHistoryWhen,
  formatTime,
} from '@/lib/format/datetime';
import { NEW_RESERVATION_PATH } from '@/lib/reservations/new-reservation';
import { reservationPath } from '@/lib/reservations/detail';
import { STATUS_META } from '@/lib/reservations/status';
import { BOARD_STATUS_META, type BoardTone, suggestWindow } from './board';
import { type BoardSelection, boardHref } from './board-query';

/**
 * View model do painel contextual do admin de slots (AdminSlots.dc.html:126-205 no desktop,
 * MobileAdminSlots.dc.html:80-161 na folha do celular): qual painel mostrar e os textos prontos.
 * Funções puras; quem busca os dados é `loadPanel` (panel-data.ts, só no servidor).
 */

type BoardEntry = SlotBoardResponse['resources'][number];
type BoardSlot = BoardEntry['slots'][number];

/** Onde o painel aparece: o card ao lado do mapa (desktop) ou a folha que sobe (celular). */
export type PanelVariant = 'aside' | 'sheet';

/** Id do título de cada variante: o foco vai para o do card depois de uma seleção (R10). */
export const PANEL_HEADING_ID: Record<PanelVariant, string> = {
  aside: 'panel-heading',
  sheet: 'sheet-heading',
};

/** Cabeçalho comum dos slots (AdminSlots.dc.html:147-152): selo, recurso, horário grande. */
export type PanelHeader = {
  /** "Slot livre" no livre (:306); o rótulo do status nos demais. */
  label: string;
  tone: BoardTone;
  resourceName: string;
  start: string;
  end: string;
  /** "Novo slot" do cabeçalho (:149): novo slot neste recurso, na primeira hora livre. */
  newSlotHref: string;
};

export type NewPanelModel = {
  kind: 'new';
  date: LocalDate;
  /** Null só num board sem recursos. */
  resourceId: string | null;
  resourceName: string | null;
  start: string;
  end: string;
  /** Opções do campo Recurso (a Tarefa 8 transforma em select). */
  resources: Array<{ id: string; name: string }>;
};

export type FreePanelModel = {
  kind: 'free';
  slotId: string;
  header: PanelHeader;
  /** "Até 12 pessoas", "1 aeronave, até Global 7500" ou "—". */
  capacity: string;
  /** "Qui, 17 dez" */
  day: string;
  /** "Paulo Reis, 10 dez às 09:12" */
  createdBy: string;
  createReservationHref: string;
};

export type PendingRequest = {
  id: string;
  name: string;
  /** "4 pessoas", "Aeronave PR-CHR" ou null (serviço). */
  pax: string | null;
  code: string;
  /** "16 dez, 18:02" */
  requestedAt: string;
};

export type PendingPanelModel = {
  kind: 'pending';
  slotId: string;
  header: PanelHeader;
  /** "3 pedidos para este horário" */
  title: string;
  requests: PendingRequest[];
};

export type ReservationSummary = {
  id: string;
  code: string;
  passengerName: string;
  /** "8 pessoas", "Aeronave PS-RTV" ou "—". */
  pax: string;
  href: string;
};

export type ReservationPanelModel = {
  kind: 'reservation';
  slotId: string;
  header: PanelHeader;
  reservation: ReservationSummary;
  /** "Fazer check-in" (confirmada) ou "Concluir atendimento" (check-in feito). */
  quickAction: 'check-in' | 'complete' | null;
};

export type ReadOnlyPanelModel = {
  kind: 'readOnly';
  slotId: string;
  header: PanelHeader;
  reservation: ReservationSummary;
  note: string;
};

/** Os dados do painel não vieram (rede, reserva sumida): o mapa continua de pé. */
export type UnavailablePanelModel = {
  kind: 'unavailable';
  slotId: string;
  header: PanelHeader;
  title: string;
  detail: string;
  retryLabel: string;
  retryHref: string;
};

export type PanelModel =
  | NewPanelModel
  | FreePanelModel
  | PendingPanelModel
  | ReservationPanelModel
  | ReadOnlyPanelModel
  | UnavailablePanelModel;

/** Identidade da seleção (sem a data): o foco só se move quando ela muda (R10). */
export function selectionKey(selection: BoardSelection): string {
  if (selection.kind === 'slot') return `slot:${selection.slotId}`;
  if (selection.kind === 'new') {
    return `new:${selection.resourceId ?? ''}:${selection.start}-${selection.end}`;
  }
  return 'none';
}

/** Um slot do board com o seu recurso e o que o cabeçalho precisa. */
export type SlotContext = {
  board: SlotBoardResponse;
  date: LocalDate;
  resource: ResourceResponse;
  slot: BoardSlot;
  now: Date;
};

export function slotContext(
  board: SlotBoardResponse,
  slotId: string,
  now: Date,
): SlotContext | null {
  for (const { resource, slots } of board.resources) {
    const slot = slots.find((s) => s.id === slotId);
    if (slot) return { board, date: board.date as LocalDate, resource, slot, now };
  }
  return null;
}

function header(ctx: SlotContext, label: string, tone: BoardTone): PanelHeader {
  const { board, date, resource, slot, now } = ctx;
  return {
    label,
    tone,
    resourceName: resource.name,
    start: formatTime(slot.startsAt),
    end: formatTime(slot.endsAt),
    newSlotHref: boardHref(date, {
      kind: 'new',
      resourceId: resource.id,
      ...suggestWindow(board, resource.id, now),
    }),
  };
}

const boardHeader = (ctx: SlotContext): PanelHeader => {
  const { label, tone } = BOARD_STATUS_META[ctx.slot.status];
  return header(ctx, label, tone);
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Painel de novo slot. Com a seleção `new`, o recurso e os horários da URL (o recurso nulo é o
 * primeiro, como no mapa). Sem seleção (só no desktop, onde o protótipo sempre mostra o
 * formulário, :127), o recurso em foco na primeira hora cheia livre.
 */
export function newPanel(
  board: SlotBoardResponse,
  selection: Extract<BoardSelection, { kind: 'new' | 'none' }>,
  options: { focusResourceId?: string | null; now?: Date } = {},
): NewPanelModel {
  const resources = board.resources.map(({ resource }) => ({
    id: resource.id,
    name: resource.name,
  }));
  const find = (id: string | null | undefined) => resources.find((r) => r.id === id);
  const wanted = selection.kind === 'new' ? selection.resourceId : options.focusResourceId;
  const resource = find(wanted) ?? resources[0] ?? null;
  const window =
    selection.kind === 'new'
      ? { start: selection.start, end: selection.end }
      : resource
        ? suggestWindow(board, resource.id, options.now)
        : { start: '06:00', end: '07:00' };
  return {
    kind: 'new',
    date: board.date as LocalDate,
    resourceId: resource?.id ?? null,
    resourceName: resource?.name ?? null,
    ...window,
    resources,
  };
}

/** Slot livre (AdminSlots.dc.html:157-170): capacidade, data, criador e as duas ações. */
export function freePanel(ctx: SlotContext): FreePanelModel {
  const { slot, resource } = ctx;
  return {
    kind: 'free',
    slotId: slot.id,
    header: header(ctx, 'Slot livre', 'free'),
    capacity: capacityText(resource) ?? '—',
    day: formatDayCompact(slot.startsAt),
    createdBy: `${slot.createdBy.name}, ${formatHistoryWhen(slot.createdAt)}`,
    createReservationHref: `${NEW_RESERVATION_PATH}?${new URLSearchParams({ slotId: slot.id }).toString()}`,
  };
}

/** "4 pessoas", "Aeronave PR-CHR" (hangar sem pessoas) ou null (AdminSlots.dc.html:224, :244). */
export function paxLabel(
  partySize: number | null,
  resourceType: ResourceType,
  registration: string | null,
): string | null {
  if (partySize !== null) return plural(partySize, 'pessoa', 'pessoas');
  if (resourceType === 'HANGAR' && registration) return `Aeronave ${registration}`;
  return null;
}

/**
 * Slot pendente (AdminSlots.dc.html:172-184): "N pedidos para este horário" e um pedido por
 * linha, na ordem de chegada (a API ordena por criação). `total` vem do `meta` da lista.
 */
export function pendingPanel(
  ctx: SlotContext,
  list: { items: ReservationResponse[]; total: number },
): PendingPanelModel {
  return {
    kind: 'pending',
    slotId: ctx.slot.id,
    header: boardHeader(ctx),
    title:
      list.total === 0
        ? 'Nenhum pedido pendente neste horário'
        : plural(list.total, 'pedido para este horário', 'pedidos para este horário'),
    requests: list.items.map((r) => ({
      id: r.id,
      name: r.passenger.fullName,
      pax: paxLabel(r.partySize, r.resource.type, r.passenger.aircraftRegistration),
      code: r.code,
      requestedAt: formatDateTime(r.createdAt),
    })),
  };
}

const READ_ONLY_NOTE = {
  COMPLETED: 'Atendimento concluído. Esta reserva não aceita mais mudanças.',
  CANCELLED: 'Reserva cancelada. O horário volta a aceitar pedidos.',
} as const;

/**
 * Slot com reserva (AdminSlots.dc.html:186-201). O status do cabeçalho é o da reserva lida agora
 * (mais novo que o do board). Confirmada e check-in feito têm ação rápida; concluída e cancelada
 * são só leitura com a nota cinza (:315).
 */
export function reservationPanel(
  ctx: SlotContext,
  r: ReservationResponse,
): ReservationPanelModel | ReadOnlyPanelModel {
  const { label, tone } = STATUS_META[r.status];
  const base = {
    slotId: ctx.slot.id,
    header: header(ctx, label, tone),
    reservation: {
      id: r.id,
      code: r.code,
      passengerName: r.passenger.fullName,
      pax: paxLabel(r.partySize, r.resource.type, r.passenger.aircraftRegistration) ?? '—',
      href: reservationPath(r.id),
    },
  };
  if (r.status === 'COMPLETED' || r.status === 'CANCELLED') {
    return { kind: 'readOnly', ...base, note: READ_ONLY_NOTE[r.status] };
  }
  const quickAction =
    r.status === 'CONFIRMED' ? 'check-in' : r.status === 'CHECKED_IN' ? 'complete' : null;
  return { kind: 'reservation', ...base, quickAction };
}

const UNAVAILABLE = {
  network: {
    title: 'Não foi possível carregar os detalhes deste slot.',
    detail: 'Tente de novo em alguns segundos.',
    retryLabel: 'Tentar novamente',
  },
  'not-found': {
    title: 'Não encontramos a reserva deste slot.',
    detail: 'Ela pode ter mudado agora há pouco. Atualize o mapa para ver a situação atual.',
    retryLabel: 'Atualizar',
  },
} as const;

/** O cabeçalho do slot (do board) com o aviso no lugar do conteúdo; relê a mesma seleção. */
export function unavailablePanel(
  ctx: SlotContext,
  reason: keyof typeof UNAVAILABLE,
): UnavailablePanelModel {
  return {
    kind: 'unavailable',
    slotId: ctx.slot.id,
    header: boardHeader(ctx),
    ...UNAVAILABLE[reason],
    retryHref: boardHref(ctx.date, { kind: 'slot', slotId: ctx.slot.id }),
  };
}
