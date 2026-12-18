import {
  type CancelReservationBody,
  cancelReservationBody,
  type ReservationHistoryResponse,
  type ReservationResponse,
  type ReservationStatus,
  type ResourceType,
  type Role,
} from '@apex/contracts';
import {
  formatDateFull,
  formatDayCompact,
  formatHistoryWhen,
  formatTime,
} from '@/lib/format/datetime';
import { RESOURCE_TYPE_LABEL, resourceArticle, type ApiFailure } from './new-reservation';
import { STATUS_META, type StatusTone } from './status';

/** Banner do Detalhe: erro da ação (409 e afins) ou o aviso azul depois de confirmar. */
export type DetailBanner = { tone: 'error' | 'info'; title: string; detail?: string };

/** O que toda ação do Detalhe devolve à tela. */
export type ActionResult = { ok: boolean; banner?: DetailBanner; fieldError?: string };

export const reservationPath = (id: string) => `/reservations/${encodeURIComponent(id)}`;

// ---------------------------------------------------------------------------------------------
// Linha do tempo
// ---------------------------------------------------------------------------------------------

type HistoryEntry = ReservationHistoryResponse['items'][number];

export type HistoryItem = {
  id: string;
  /** Título do protótipo para o status de chegada ("Reserva criada", "Confirmada", …). */
  title: string;
  /** "de Pendente para Confirmada" (para leitores de tela); null na criação. */
  transition: string | null;
  /** "Marina Alves, 16 dez às 18:02" ou "Sistema, …". */
  meta: string;
  reason: string | null;
  tone: StatusTone;
};

/** Títulos do protótipo (Detail.dc.html, STEPS; MobileDetail.dc.html, EV). */
const HISTORY_TITLE: Record<ReservationStatus, string> = {
  PENDING: 'Reserva criada',
  CONFIRMED: 'Confirmada',
  CHECKED_IN: 'Check-in feito',
  COMPLETED: 'Atendimento concluído',
  CANCELLED: 'Cancelada',
};

function actorName(entry: HistoryEntry): string {
  if (entry.actorKind === 'SYSTEM') return 'Sistema';
  return entry.actor?.name ?? 'Usuário';
}

/**
 * Histórico da API (cronológico) → linha do tempo do protótipo, com a mais recente em cima
 * (Detail.dc.html: `path.slice().reverse()`). Ordem pelo instante e, nos empates, pelo id, para
 * não depender da ordem da resposta.
 */
export function toHistoryItems(items: readonly HistoryEntry[]): HistoryItem[] {
  return [...items]
    .sort(
      (a, b) =>
        Date.parse(b.occurredAt) - Date.parse(a.occurredAt) ||
        (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
    )
    .map((entry) => ({
      id: entry.id,
      title: HISTORY_TITLE[entry.toStatus],
      transition: entry.fromStatus
        ? `de ${STATUS_META[entry.fromStatus].label} para ${STATUS_META[entry.toStatus].label}`
        : null,
      meta: `${actorName(entry)}, ${formatHistoryWhen(entry.occurredAt)}`,
      reason: entry.reason ? `Motivo: ${entry.reason}` : null,
      tone: STATUS_META[entry.toStatus].tone,
    }));
}

// ---------------------------------------------------------------------------------------------
// Cartão e passageiro
// ---------------------------------------------------------------------------------------------

export type DetailView = {
  id: string;
  code: string;
  status: ReservationStatus;
  resourceName: string;
  resourceType: ResourceType;
  /** "Gate, Terminal E" (Detail.dc.html:46). */
  resourceLine: string;
  start: string;
  end: string;
  /** "Quinta, 17 de dezembro de 2026" (desktop). */
  dateFull: string;
  /** "Qui, 17 dez" (canhoto do celular). */
  dateCompact: string;
  /** "3" e "de até 16"; "—" quando o recurso não conta pessoas. */
  people: { value: string; of: string | null };
  passenger: { name: string; document: string; email: string; aircraft: string };
  createdBy: string;
  notes: string;
};

const DASH = '—';

/** Reserva da API → o que o cartão e "Passageiro principal" mostram. Documento já vem mascarado (ou completo, para ADMIN). */
export function toDetailView(r: ReservationResponse): DetailView {
  const { resource, passenger } = r;
  return {
    id: r.id,
    code: r.code,
    status: r.status,
    resourceName: resource.name,
    resourceType: resource.type,
    resourceLine: `${RESOURCE_TYPE_LABEL[resource.type]}, ${resource.location}`,
    start: formatTime(r.slot.startsAt),
    end: formatTime(r.slot.endsAt),
    dateFull: formatDateFull(r.slot.startsAt),
    dateCompact: formatDayCompact(r.slot.startsAt),
    people:
      r.partySize === null
        ? { value: DASH, of: null }
        : {
            value: String(r.partySize),
            of: resource.capacity !== null ? `de até ${resource.capacity}` : null,
          },
    passenger: {
      name: passenger.fullName,
      document: passenger.document,
      email: passenger.email,
      aircraft: passenger.aircraftRegistration ?? DASH,
    },
    createdBy: r.createdBy.name,
    notes: r.notes?.trim() ? r.notes : DASH,
  };
}

// ---------------------------------------------------------------------------------------------
// Ações: faixa, nota de leitura, aviso de recusados, diálogo de cancelamento
// ---------------------------------------------------------------------------------------------

const isFinal = (status: ReservationStatus) => status === 'COMPLETED' || status === 'CANCELLED';

/** A faixa de ações existe para AGENT e ADMIN em reserva ativa (Detail.dc.html, showActions). */
export function showActionBar(role: Role, status: ReservationStatus): boolean {
  return role !== 'VIEWER' && !isFinal(status);
}

/** Nota azul de só leitura (Detail.dc.html, readOnlyText). */
export function readOnlyNote(role: Role, status: ReservationStatus): string | null {
  if (role === 'VIEWER')
    return 'Seu acesso é de leitura. Para confirmar, fazer check-in ou cancelar, fale com um agente do terminal.';
  if (isFinal(status)) return 'Reservas concluídas ou canceladas não podem mais ser alteradas.';
  return null;
}

/** Aviso azul depois de confirmar (design-tokens v3.2): só quando a confirmação recusou pedidos. */
export function rejectedNotice(code: string, rejectedCount: number): string | null {
  return rejectedCount > 0 ? confirmedNotice(code, rejectedCount) : null;
}

/**
 * "Reserva {código} confirmada." e, havendo, " {n} pedido(s) recusado(s) por conflito de horário."
 * (AdminSlots.dc.html:311, com a contagem que a API devolve em `rejectedCount`). O painel do admin
 * mostra sempre; o Detalhe só quando houve recusa (`rejectedNotice`).
 */
export function confirmedNotice(code: string, rejectedCount: number): string {
  if (rejectedCount <= 0) return `Reserva ${code} confirmada.`;
  const pedidos = rejectedCount === 1 ? '1 pedido recusado' : `${rejectedCount} pedidos recusados`;
  return `Reserva ${code} confirmada. ${pedidos} por conflito de horário.`;
}

/**
 * Textos do diálogo de cancelamento: o do modal (Detail.dc.html:103-104) e o da folha do celular
 * (MobileDetail.dc.html:90-91). "a passageira" do protótipo vira "o passageiro principal": o texto
 * vale para qualquer reserva.
 */
export function cancelDialogCopy(r: Pick<ReservationResponse, 'code' | 'resource' | 'slot'>): {
  title: string;
  titleMobile: string;
  body: string;
  bodyMobile: string;
} {
  const what = `${resourceArticle(r.resource.type)} ${r.resource.name} das ${formatTime(r.slot.startsAt)} volta a ficar disponível`;
  const closing = 'Uma reserva cancelada não pode ser reaberta.';
  return {
    title: `Cancelar a reserva ${r.code}?`,
    titleMobile: 'Cancelar esta reserva?',
    body: `${what} e o passageiro principal recebe um e-mail. ${closing}`,
    bodyMobile: `${what}. ${closing}`,
  };
}

export const CANCEL_REASON_MAX = 300;

/** Motivo do cancelamento pelo mesmo schema da API: opcional, aparado, até 300 caracteres. */
export function readCancelReason(
  data: FormData,
): { ok: true; body: CancelReservationBody } | { ok: false; error: string } {
  const raw = data.get('reason');
  const parsed = cancelReservationBody.safeParse({ reason: typeof raw === 'string' ? raw : '' });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Motivo inválido.' };
  }
  return { ok: true, body: parsed.data.reason ? { reason: parsed.data.reason } : {} };
}

export type ActionFailure =
  | { kind: 'unauthenticated' }
  /** `refresh`: a reserva mudou ou a regra barrou; a tela relê a reserva junto com o banner. */
  | { kind: 'banner'; banner: DetailBanner; refresh: boolean };

/** Detalhe do banner quando a tela é relida (o Detalhe; o admin passa o seu). */
export const REFRESHED_DETAIL = 'A reserva abaixo já mostra a situação atual.';

/**
 * Erro de uma ação (confirmar, check-in, concluir, cancelar; no admin também criar e remover slot)
 * → o que a tela mostra. A mensagem da API vai no banner (ela já fala a regra em pt-BR). Em
 * 409/422/404 a tela é relida, para os botões e o status mostrarem a situação de agora, e o banner
 * diz isso (`refreshDetail`). Em rede ou 5xx não: a releitura também falharia e derrubaria a tela
 * no error boundary.
 */
export function describeActionFailure(
  error: ApiFailure,
  refreshDetail: string = REFRESHED_DETAIL,
): ActionFailure {
  if (error.code === 'NETWORK_ERROR' || error.code === 'INVALID_RESPONSE' || error.status >= 500) {
    return {
      kind: 'banner',
      refresh: false,
      banner: {
        tone: 'error',
        title: 'Não foi possível falar com o servidor.',
        detail: 'Tente de novo em alguns segundos.',
      },
    };
  }
  if (error.status === 401) return { kind: 'unauthenticated' };
  const refresh = error.status === 409 || error.status === 422 || error.status === 404;
  return {
    kind: 'banner',
    refresh,
    banner: {
      tone: 'error',
      title: error.message,
      ...(refresh && { detail: refreshDetail }),
    },
  };
}
