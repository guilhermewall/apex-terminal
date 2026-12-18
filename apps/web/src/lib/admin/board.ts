import type { LocalDate, ResourceType, SlotBoardResponse, SlotBoardStatus } from '@apex/contracts';
import {
  formatShortDay,
  formatTime,
  minutesFromDayStart,
  noonInSaoPaulo,
} from '@/lib/format/datetime';
import { STATUS_META, type StatusTone } from '@/lib/reservations/status';
import { type BoardSelection, boardHref, timeToMinutes } from './board-query';

/**
 * View model do mapa do dia (AdminSlots.dc.html e MobileAdminSlots.dc.html): posições no eixo,
 * rótulos e `aria-label` literais do protótipo, a lista do recurso em foco e a proposta de novo
 * slot. Funções puras, sem Nest, sem fetch e sem fuso da máquina: tudo é lido em São Paulo via
 * `lib/format/datetime`. Roda no servidor (a página) e no navegador (o formulário da Tarefa 8
 * reaproveita `validateProposal`).
 */

type BoardResource = SlotBoardResponse['resources'][number];
type BoardSlot = BoardResource['slots'][number];

/** Tom do bloco: os cinco status de reserva + "livre" (`ST` do protótipo, AdminSlots.dc.html:247-254). */
export type BoardTone = StatusTone | 'free';

/** Rótulos do mapa: os de reserva vêm de STATUS_META (as cores também); só "Livre" é novo. */
export const BOARD_STATUS_META: Record<SlotBoardStatus, { label: string; tone: BoardTone }> = {
  FREE: { label: 'Livre', tone: 'free' },
  ...STATUS_META,
};

/** Eixo do mapa: 06:00 a 24:00 de São Paulo (18 horas), como `pos()` do protótipo (:257). */
const AXIS_START = 6 * 60;
const AXIS_END = 24 * 60;
const AXIS_SPAN = AXIS_END - AXIS_START;
export const AXIS_HOURS = 18;

export type AxisPosition = { leftPct: number; widthPct: number };

/** Minutos do dia → posição no eixo, cortada nas bordas; null se nada sobra dentro do eixo. */
function axisPosition(startMin: number, endMin: number): AxisPosition | null {
  const from = Math.max(startMin, AXIS_START);
  const to = Math.min(endMin, AXIS_END);
  if (to <= from) return null;
  return {
    leftPct: ((from - AXIS_START) / AXIS_SPAN) * 100,
    widthPct: ((to - from) / AXIS_SPAN) * 100,
  };
}

/**
 * Posição de um slot no eixo 06:00–24:00 de São Paulo do dia `date` (Foco de revisão 1). Um fim
 * depois das 24:00 (00:30 do dia seguinte) é cortado na borda direita; um início antes das 06:00,
 * na esquerda; um slot inteiro fora do eixo dá null. Nada sai da trilha.
 */
export function boardPosition(
  startsAtIso: string,
  endsAtIso: string,
  date: LocalDate,
): AxisPosition | null {
  return axisPosition(minutesFromDayStart(startsAtIso, date), minutesFromDayStart(endsAtIso, date));
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * O mínimo do board para validar e desenhar uma proposta: recurso (id, nome, tipo) e as janelas
 * dos slots. O board inteiro serve (`SlotBoardResponse` encaixa); no navegador vai só isto, sem
 * criador nem contagem de pedidos.
 */
export type ProposalBoard = {
  date: string;
  resources: Array<{
    resource: { id: string; name: string; type: ResourceType };
    slots: Array<{ id: string; startsAt: string; endsAt: string }>;
  }>;
};

/** Recorte do board para o navegador (o formulário de novo slot e a proposta ao vivo no mapa). */
export function toProposalBoard(board: ProposalBoard): ProposalBoard {
  return {
    date: board.date,
    resources: board.resources.map(({ resource, slots }) => ({
      resource: { id: resource.id, name: resource.name, type: resource.type },
      slots: slots.map(({ id, startsAt, endsAt }) => ({ id, startsAt, endsAt })),
    })),
  };
}

/**
 * Resultado de `validateProposal`. Os motivos que o protótipo escreve (a frase sai de
 * `proposalMessage`, lib/admin/mutations.ts; AdminSlots.dc.html:274):
 * - `END_NOT_AFTER_START` → "O fim precisa ser depois do início."
 * - `OVERLAP` → "{A|O} {resourceName} já tem um slot das {clash.start} às {clash.end} que sobrepõe
 *   este horário." (o artigo pelo tipo do recurso: "A" na sala VIP, "O" nos demais)
 * Sem frase no protótipo (textos nossos, no mesmo tom): `INVALID_TIME` (campo vazio ou fora de
 * HH:MM), `UNKNOWN_RESOURCE` (recurso fora do board do dia) e `IN_PAST` (começa agora ou antes; a
 * API recusaria com SLOT_IN_PAST).
 */
export type ProposalCheck =
  | { ok: true }
  | { ok: false; reason: 'INVALID_TIME' | 'END_NOT_AFTER_START' | 'UNKNOWN_RESOURCE' | 'IN_PAST' }
  | {
      ok: false;
      reason: 'OVERLAP';
      resourceName: string;
      resourceType: ResourceType;
      clash: { slotId: string; start: string; end: string };
    };

export type ProposalReason = Extract<ProposalCheck, { ok: false }>['reason'];

/**
 * A única régua de um novo slot no front (mapa e formulário): ordem dos horários, recurso do board,
 * passado (só com `now`) e sobreposição com outro slot do mesmo recurso, em janela semiaberta
 * (terminar às 14:00 não conflita com começar às 14:00, como `TimeWindow.overlaps` da API).
 * `start`/`end` são HH:MM do dia do board em São Paulo; os slots do board são lidos em minutos desde
 * 00:00 desse dia, então um slot que vai até 00:30 do dia seguinte conta até 24:30.
 * A API continua sendo quem decide (slots de outro dia que invadem este não estão no board).
 */
export function validateProposal(
  board: ProposalBoard,
  resourceId: string,
  start: string,
  end: string,
  now?: Date,
): ProposalCheck {
  if (!TIME.test(start) || !TIME.test(end)) return { ok: false, reason: 'INVALID_TIME' };
  const from = timeToMinutes(start);
  const to = timeToMinutes(end);
  if (to <= from) return { ok: false, reason: 'END_NOT_AFTER_START' };
  const entry = board.resources.find(({ resource }) => resource.id === resourceId);
  if (!entry) return { ok: false, reason: 'UNKNOWN_RESOURCE' };
  const date = board.date as LocalDate;
  if (now && from <= minutesFromDayStart(now.toISOString(), date)) {
    return { ok: false, reason: 'IN_PAST' };
  }
  const clash = entry.slots.find(
    (s) => from < minutesFromDayStart(s.endsAt, date) && minutesFromDayStart(s.startsAt, date) < to,
  );
  if (clash) {
    return {
      ok: false,
      reason: 'OVERLAP',
      resourceName: entry.resource.name,
      resourceType: entry.resource.type,
      clash: { slotId: clash.id, start: formatTime(clash.startsAt), end: formatTime(clash.endsAt) },
    };
  }
  return { ok: true };
}

/** Bloco tracejado do novo slot e o anel vermelho no slot que ele sobrepõe (se houver). */
export type ProposalOverlay = {
  resourceId: string;
  proposal: BoardProposal | null;
  clash: (AxisPosition & { slotId: string }) | null;
};

/**
 * O que o mapa desenha para um novo slot (AdminSlots.dc.html:290-291): a proposta na trilha do
 * recurso (verde se `validateProposal` passa, vermelha se não) e o slot em conflito. Recurso nulo
 * = o primeiro do board; recurso fora do board = nada (a página já o descarta). Fim antes do
 * início ou horário mal formado não têm largura: sem proposta (o protótipo também não desenha).
 * Usado pela proposta ao vivo do mapa (`LiveProposal`), que relê a URL enquanto se digita.
 */
export function proposalOverlay(
  board: ProposalBoard,
  selection: BoardSelection,
  now?: Date,
): ProposalOverlay | null {
  if (selection.kind !== 'new') return null;
  const resourceId = selection.resourceId ?? board.resources[0]?.resource.id;
  const entry = board.resources.find(({ resource }) => resource.id === resourceId);
  if (!entry) return null;
  const date = board.date as LocalDate;
  const { start, end } = selection;
  const check = validateProposal(board, entry.resource.id, start, end, now);
  const drawable =
    check.ok || (check.reason !== 'END_NOT_AFTER_START' && check.reason !== 'INVALID_TIME');
  const position = drawable ? axisPosition(timeToMinutes(start), timeToMinutes(end)) : null;
  const clashSlot =
    !check.ok && check.reason === 'OVERLAP'
      ? entry.slots.find((s) => s.id === check.clash.slotId)
      : undefined;
  const clashPosition = clashSlot && boardPosition(clashSlot.startsAt, clashSlot.endsAt, date);
  return {
    resourceId: entry.resource.id,
    proposal: position
      ? { ...position, valid: check.ok, aria: `Novo slot proposto, ${start} às ${end}` }
      : null,
    clash: clashSlot && clashPosition ? { ...clashPosition, slotId: clashSlot.id } : null,
  };
}

export type BoardBlock = AxisPosition & {
  id: string;
  status: SlotBoardStatus;
  /** Nº de pedidos dentro do bloco pendente; vazio nos demais. */
  label: string;
  aria: string;
  selected: boolean;
  href: string;
};

export type BoardCell = { hour: string; aria: string; href: string; strongLine: boolean };

export type BoardProposal = AxisPosition & { valid: boolean; aria: string };

export type BoardTrack = {
  resourceId: string;
  name: string;
  focused: boolean;
  cells: BoardCell[];
  blocks: BoardBlock[];
};

export type BoardListItem = {
  id: string;
  start: string;
  end: string;
  status: SlotBoardStatus;
  /** "Pendente, 3 pedidos" (coluna Situação do desktop). */
  state: string;
  /** Subtítulo do cartão do celular; null quando o board não tem o dado (passageiro, código). */
  mobileSub: string | null;
  /** aria do cartão do celular (o mesmo do bloco). */
  aria: string;
  /** "Ver slot das 15:00 às 16:00" */
  verAria: string;
  selected: boolean;
  href: string;
};

export type BoardChip = { resourceId: string; name: string; on: boolean; href: string };

export type BoardView = {
  date: LocalDate;
  /** Recorte do board para a proposta ao vivo (`LiveProposal`) e o formulário de novo slot. */
  proposalBoard: ProposalBoard;
  /** "17 dez" */
  dayShort: string;
  tracks: BoardTrack[];
  /** Chips "Recurso" do celular. */
  chips: BoardChip[];
  focus: {
    resourceId: string;
    name: string;
    items: BoardListItem[];
    /** Blocos da mini trilha do celular (os mesmos da trilha grande). */
    blocks: BoardBlock[];
    /** "Novo slot" do celular: o recurso em foco, na primeira hora cheia livre. */
    newHref: string;
  } | null;
};

const hh = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Hangar 3, 11:00 às 13:00, check-in feito" (+ ", 3 pedidos" quando pendente). */
function slotAria(resourceName: string, s: BoardSlot): string {
  const n = s.status === 'PENDING' ? s.pendingCount : 0;
  const label = BOARD_STATUS_META[s.status].label.toLowerCase();
  const requests = n ? `, ${plural(n, 'pedido', 'pedidos')}` : '';
  return `${resourceName}, ${formatTime(s.startsAt)} às ${formatTime(s.endsAt)}, ${label}${requests}`;
}

/** Janela de 1 h da célula `i` (0 = 06:00); a última vai até 23:59 (AdminSlots.dc.html:280). */
const cellWindow = (i: number) => ({
  start: hh(6 + i),
  end: i === AXIS_HOURS - 1 ? '23:59' : hh(7 + i),
});

/**
 * Monta o mapa a partir do board e da seleção (já reconciliada). `focusResourceId` é o recurso
 * pedido na URL sem seleção (chips do celular); `now` deixa vermelha a proposta no passado e faz o
 * "Novo slot" do celular sugerir uma hora futura.
 */
export function buildBoardView(
  board: SlotBoardResponse,
  selection: BoardSelection,
  options: { focusResourceId?: string | null; now?: Date } = {},
): BoardView {
  const date = board.date as LocalDate;
  const { now } = options;
  const firstId = board.resources[0]?.resource.id ?? null;
  const has = (id: string | null | undefined): id is string =>
    !!id && board.resources.some(({ resource }) => resource.id === id);

  const selectedSlotResource =
    selection.kind === 'slot'
      ? (board.resources.find(({ slots }) => slots.some((s) => s.id === selection.slotId))?.resource
          .id ?? null)
      : null;
  const proposalResource =
    selection.kind === 'new' ? (has(selection.resourceId) ? selection.resourceId : firstId) : null;
  const focusId =
    selectedSlotResource ??
    proposalResource ??
    (has(options.focusResourceId) ? options.focusResourceId : firstId);

  const tracks: BoardTrack[] = board.resources.map(({ resource, slots }) => {
    const cells = Array.from({ length: AXIS_HOURS }, (_, i) => {
      const window = cellWindow(i);
      return {
        hour: window.start,
        aria: `Novo slot em ${resource.name} às ${window.start}`,
        href: boardHref(date, { kind: 'new', resourceId: resource.id, ...window }),
        strongLine: i % 3 === 2,
      };
    });
    const blocks = slots.flatMap((s): BoardBlock[] => {
      const position = boardPosition(s.startsAt, s.endsAt, date);
      if (!position) return [];
      return [
        {
          ...position,
          id: s.id,
          status: s.status,
          label: s.status === 'PENDING' && s.pendingCount > 0 ? String(s.pendingCount) : '',
          aria: slotAria(resource.name, s),
          selected: selection.kind === 'slot' && selection.slotId === s.id,
          href: boardHref(date, { kind: 'slot', slotId: s.id }),
        },
      ];
    });
    return {
      resourceId: resource.id,
      name: resource.name,
      focused: resource.id === focusId,
      cells,
      blocks,
    };
  });

  const chips = board.resources.map(({ resource }) => ({
    resourceId: resource.id,
    name: resource.name,
    on: resource.id === focusId,
    href: boardHref(date, { kind: 'none' }, resource.id),
  }));

  const focusEntry = board.resources.find(({ resource }) => resource.id === focusId);
  const focusTrack = tracks.find((t) => t.resourceId === focusId);
  const focus =
    focusEntry && focusTrack
      ? {
          resourceId: focusEntry.resource.id,
          name: focusEntry.resource.name,
          items: focusEntry.slots.map((s) =>
            listItem(focusEntry.resource.name, s, selection, date),
          ),
          blocks: focusTrack.blocks,
          newHref: boardHref(date, {
            kind: 'new',
            resourceId: focusEntry.resource.id,
            ...suggestWindow(board, focusEntry.resource.id, now),
          }),
        }
      : null;

  return {
    date,
    proposalBoard: toProposalBoard(board),
    dayShort: formatShortDay(noonInSaoPaulo(date)),
    tracks,
    chips,
    focus,
  };
}

function listItem(
  resourceName: string,
  s: BoardSlot,
  selection: BoardSelection,
  date: LocalDate,
): BoardListItem {
  const start = formatTime(s.startsAt);
  const end = formatTime(s.endsAt);
  const { label } = BOARD_STATUS_META[s.status];
  const n = s.status === 'PENDING' ? s.pendingCount : 0;
  return {
    id: s.id,
    start,
    end,
    status: s.status,
    state: n ? `${label}, ${plural(n, 'pedido', 'pedidos')}` : label,
    // O protótipo mostra passageiro e código nos outros estados (MobileAdminSlots.dc.html:238),
    // dados que o board não traz: sem subtítulo ali.
    mobileSub: n
      ? `${plural(n, 'pedido', 'pedidos')} disputando`
      : s.status === 'FREE'
        ? 'Sem pedidos'
        : null,
    aria: slotAria(resourceName, s),
    verAria: `Ver slot das ${start} às ${end}`,
    selected: selection.kind === 'slot' && selection.slotId === s.id,
    href: boardHref(date, { kind: 'slot', slotId: s.id }),
  };
}

/**
 * Primeira hora cheia do eixo que passa em `validateProposal`; senão, a primeira célula. É o
 * horário do "Novo slot" do celular e do painel de novo slot sem seleção (Tarefa 7).
 */
export function suggestWindow(board: ProposalBoard, resourceId: string, now?: Date) {
  for (let i = 0; i < AXIS_HOURS; i++) {
    const window = cellWindow(i);
    if (validateProposal(board, resourceId, window.start, window.end, now).ok) return window;
  }
  return cellWindow(0);
}
