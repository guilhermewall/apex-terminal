import {
  type CreateReservationBody,
  createReservationBody,
  ErrorCode,
  type LocalDate,
  localDate,
  type PublicSlotResponse,
  type ResourceResponse,
  type ResourceType,
  type SlotResponse,
  uuid,
} from '@apex/contracts';
import { formatTime } from '@/lib/format/datetime';

/**
 * Regras puras da Nova reserva (NewReservation.dc.html, MobileNew.dc.html), usadas pelo formulário
 * (client), pela action e pela página (servidor). Nada aqui toca rede, cookie ou relógio sozinho.
 */

export const NEW_RESERVATION_PATH = '/reservations/new';
/** Teto do stepper de Pessoas (tweak `pessoas` do protótipo: 1 a 30). A regra R7 é por recurso. */
export const MAX_PEOPLE = 30;

/** Campos do formulário, com os caminhos do `createReservationBody` (os mesmos `fields` da API). */
export type CreateField =
  | 'slotId'
  | 'partySize'
  | 'passenger.fullName'
  | 'passenger.document'
  | 'passenger.email'
  | 'passenger.aircraftRegistration'
  | 'notes';

const FIELDS: readonly CreateField[] = [
  'slotId',
  'partySize',
  'passenger.fullName',
  'passenger.document',
  'passenger.email',
  'passenger.aircraftRegistration',
  'notes',
];

export type FieldErrors = Partial<Record<CreateField, string>>;

/** O que a pessoa digitou, como texto (exceto Pessoas). Volta no estado para o formulário sem JS. */
export type CreateValues = {
  slotId: string;
  /** Ausente quando o recurso não conta pessoas (hangar, serviço). */
  partySize?: number;
  fullName: string;
  document: string;
  email: string;
  aircraftRegistration: string;
  notes: string;
};

export type CreateBanner = {
  code: string;
  /** Mensagem da API (ou a nossa, para falha de rede). */
  message: string;
  /** Título mais específico que a tela mostra no lugar da mensagem (ex.: o 409 do protótipo). */
  title?: string;
  detail?: string;
};

/** Horários de um dia (todos os do recurso, com os ocupados), já sem os que começaram. */
export type DaySlots = { date: LocalDate; slots: SlotResponse[]; fetchedAt: string };

/**
 * Estado da action de criação. `idempotencyKey` nasce na página (uma por montagem do formulário)
 * e só muda quando a API dá resposta definitiva; `daySlots` chega quando o horário escolhido se
 * perdeu (409 e afins), já relido na API.
 */
export type CreateState = {
  idempotencyKey: string;
  fieldErrors?: FieldErrors;
  banner?: CreateBanner;
  values?: CreateValues;
  daySlots?: DaySlots;
};

const text = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === 'string' ? value : '';
};

export function readCreateForm(data: FormData): {
  idempotencyKey: string;
  date: string;
  values: CreateValues;
} {
  const rawParty = text(data, 'partySize').trim();
  const partySize = rawParty === '' ? undefined : Number(rawParty);
  return {
    idempotencyKey: text(data, 'idempotencyKey'),
    date: text(data, 'date'),
    values: {
      slotId: text(data, 'slotId'),
      ...(partySize !== undefined && { partySize }),
      fullName: text(data, 'passenger.fullName'),
      document: text(data, 'passenger.document'),
      email: text(data, 'passenger.email'),
      aircraftRegistration: text(data, 'passenger.aircraftRegistration'),
      notes: text(data, 'notes'),
    },
  };
}

const blankToUndefined = (value: string): string | undefined => {
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

const isField = (value: string): value is CreateField =>
  (FIELDS as readonly string[]).includes(value);

/**
 * Valida com o MESMO `createReservationBody` da API (client e action). Opcionais em branco saem do
 * corpo; a matrícula vai em maiúsculas. Sem horário, a mensagem pede o horário: o "Identificador
 * inválido." do uuid não diz nada a quem preenche.
 */
export function validateCreate(
  values: CreateValues,
): { ok: true; body: CreateReservationBody } | { ok: false; fieldErrors: FieldErrors } {
  if (values.slotId.trim() === '') {
    return { ok: false, fieldErrors: { slotId: 'Escolha um horário.' } };
  }
  const registration = blankToUndefined(values.aircraftRegistration);
  const notes = blankToUndefined(values.notes);
  const parsed = createReservationBody.safeParse({
    slotId: values.slotId.trim(),
    ...(values.partySize !== undefined && { partySize: values.partySize }),
    passenger: {
      fullName: values.fullName,
      document: values.document.trim(),
      email: values.email.trim(),
      ...(registration && { aircraftRegistration: registration.toUpperCase() }),
    },
    ...(notes && { notes }),
  });
  if (parsed.success) return { ok: true, body: parsed.data };
  const fieldErrors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const path = issue.path.join('.');
    if (isField(path) && !fieldErrors[path]) fieldErrors[path] = issue.message;
  }
  return { ok: false, fieldErrors };
}

/** Artigo e particípio por tipo: "A Sala VIP …confirmada", "O Gate …confirmado". */
const FEMININE: ReadonlySet<ResourceType> = new Set(['VIP_LOUNGE']);
export const resourceArticle = (type: ResourceType) => (FEMININE.has(type) ? 'A' : 'O');
const confirmed = (type: ResourceType) => (FEMININE.has(type) ? 'confirmada' : 'confirmado');
const of = (type: ResourceType) => (FEMININE.has(type) ? 'da' : 'do');

/**
 * Erro do campo Pessoas quando o grupo não cabe (design-tokens v3: "nomeando o limite e uma
 * alternativa"; MobileNew.dc.html:60). A alternativa é o recurso do mesmo tipo com a menor
 * capacidade que comporta o grupo; sem nenhuma, só pede para reduzir.
 */
export function capacityOverflow(
  resource: ResourceResponse,
  people: number,
  all: readonly ResourceResponse[],
): string | null {
  if (resource.capacity === null || people <= resource.capacity) return null;
  const limit = `${resourceArticle(resource.type)} ${resource.name} recebe até ${resource.capacity} pessoas.`;
  const alternative = all
    .filter((r) => r.id !== resource.id && r.type === resource.type && (r.capacity ?? 0) >= people)
    .sort((a, b) => (a.capacity ?? 0) - (b.capacity ?? 0))[0];
  if (!alternative) return `${limit} Reduza o grupo.`;
  return `${limit} Reduza o grupo ou escolha ${resourceArticle(alternative.type).toLowerCase()} ${alternative.name} (até ${alternative.capacity}).`;
}

export type SlotChoice = {
  id: string;
  /** "13:00–14:00" */
  label: string;
  /** "13:00" (rodapé e resumo) */
  start: string;
  taken: boolean;
  selected: boolean;
  /** "Já confirmado" / "Selecionado" / "Disponível" (MobileNew.dc.html:135) */
  note: string;
};

export function slotChoices(
  slots: readonly SlotResponse[],
  resourceId: string,
  selectedId: string | null,
): SlotChoice[] {
  return slots
    .filter((slot) => slot.resourceId === resourceId)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((slot) => {
      const taken = !slot.available;
      const selected = !taken && slot.id === selectedId;
      const start = formatTime(slot.startsAt);
      return {
        id: slot.id,
        label: `${start}–${formatTime(slot.endsAt)}`,
        start,
        taken,
        selected,
        note: taken ? 'Já confirmado' : selected ? 'Selecionado' : 'Disponível',
      };
    });
}

// Dia civil → instante ao meio-dia de São Paulo (UTC−3): o dia formatado lá é sempre o próprio.
const noon = (date: LocalDate) => `${date}T15:00:00.000Z`;
const TZ = 'America/Sao_Paulo';
const shortDay = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: 'numeric', month: 'short' });
const shortWeekday = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, weekday: 'short' });

/** "17 dez" */
export function dayLabel(date: LocalDate): string {
  return shortDay
    .format(new Date(noon(date)))
    .replace('.', '')
    .replace(' de ', ' ');
}

/** "Qui, 17 dez" (chip de data do MobileNew.dc.html:39) */
export function dayChipLabel(date: LocalDate): string {
  const weekday = shortWeekday.format(new Date(noon(date))).replace('.', '');
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${dayLabel(date)}`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Última linha do card do recurso: livres no dia (verde) ou "Sem horários" / "Pequena para N
 * pessoas" (vermelho, e o card esmaece). Desktop diz "hoje" ou o dia; o celular, só a contagem.
 */
export function availabilityLine(
  resource: ResourceResponse,
  freeCount: number,
  people: number,
  { date, today, variant }: { date: LocalDate; today: LocalDate; variant: 'desktop' | 'mobile' },
): { text: string; tone: 'ok' | 'bad'; dim?: true } {
  if (resource.capacity !== null && people > resource.capacity) {
    return { text: `Pequena para ${people} pessoas`, tone: 'bad', dim: true };
  }
  const when = variant === 'mobile' ? '' : date === today ? ' hoje' : ` em ${dayLabel(date)}`;
  if (freeCount === 0) return { text: `Sem horários${when}`, tone: 'bad' };
  return { text: `${plural(freeCount, 'horário livre', 'horários livres')}${when}`, tone: 'ok' };
}

export const RESOURCE_TYPE_LABEL: Record<ResourceType, string> = {
  VIP_LOUNGE: 'Sala VIP',
  GATE: 'Gate',
  HANGAR: 'Hangar',
  FUEL: 'Combustível',
  CATERING: 'Catering',
  HANDLING: 'Handling',
};

const SERVICES: ReadonlySet<ResourceType> = new Set(['FUEL', 'CATERING', 'HANDLING']);
export const isService = (type: ResourceType) => SERVICES.has(type);

/** "Sala VIP, Terminal 1, piso superior" (desktop) / "Sala VIP, até 12 pessoas" (celular). */
export function resourceSubtitle(
  resource: ResourceResponse,
  variant: 'desktop' | 'mobile',
): string {
  if (isService(resource.type)) return 'Serviço, não conta pessoas';
  const label = RESOURCE_TYPE_LABEL[resource.type];
  if (variant === 'desktop') return `${label}, ${resource.location}`;
  if (resource.capacity !== null) return `${label}, até ${resource.capacity} pessoas`;
  return resource.capacityLabel ? `${label}, ${resource.capacityLabel}` : label;
}

const TYPE_ORDER: ResourceType[] = ['VIP_LOUNGE', 'GATE', 'HANGAR', 'FUEL', 'CATERING', 'HANDLING'];

/** Recursos agrupados por tipo, na ordem dos filtros do protótipo; por nome dentro do tipo. */
export function sortResources<T extends Pick<ResourceResponse, 'type' | 'name'>>(
  list: readonly T[],
): T[] {
  return [...list].sort(
    (a, b) =>
      TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) ||
      a.name.localeCompare(b.name, 'pt-BR', { numeric: true }),
  );
}

/** Filtros de tipo: os 7 do desktop (NewReservation.dc.html:152) e os 5 do celular (MobileNew:88-92). */
export type TypeFilter = 'ALL' | ResourceType | 'SERVICES';
export const DESKTOP_FILTERS: { value: TypeFilter; label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'VIP_LOUNGE', label: 'Sala VIP' },
  { value: 'GATE', label: 'Gate' },
  { value: 'HANGAR', label: 'Hangar' },
  { value: 'FUEL', label: 'Combustível' },
  { value: 'CATERING', label: 'Catering' },
  { value: 'HANDLING', label: 'Handling' },
];
export const MOBILE_FILTERS: { value: TypeFilter; label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'VIP_LOUNGE', label: 'Sala VIP' },
  { value: 'GATE', label: 'Gate' },
  { value: 'HANGAR', label: 'Hangar' },
  { value: 'SERVICES', label: 'Serviços' },
];

export function matchesFilter(type: ResourceType, filter: TypeFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'SERVICES') return isService(type);
  return type === filter;
}

export type NewStep = 'resource';
export type NewParams = { date?: LocalDate; slotId?: string; resourceId?: string; step?: NewStep };
type RawParams = Record<string, string | string[] | undefined>;

const single = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : undefined;

/** Parâmetros da URL; o que não for válido é ignorado (a tela abre no padrão). */
export function parseNewParams(raw: RawParams): NewParams {
  const params: NewParams = {};
  const date = single(raw.date);
  if (date && localDate.safeParse(date).success) params.date = date;
  const slotId = single(raw.slotId);
  if (slotId && uuid.safeParse(slotId).success) params.slotId = slotId;
  const resourceId = single(raw.resourceId);
  if (resourceId && resourceId.length <= 100) params.resourceId = resourceId;
  if (single(raw.step) === 'resource') params.step = 'resource';
  return params;
}

export function newReservationHref(params: NewParams): string {
  const search = new URLSearchParams();
  for (const key of ['date', 'slotId', 'resourceId', 'step'] as const) {
    const value = params[key];
    if (value) search.set(key, value);
  }
  const query = search.toString();
  return query ? `${NEW_RESERVATION_PATH}?${query}` : NEW_RESERVATION_PATH;
}

/**
 * Banner de um horário que não dá mais (409 no envio, ou `?slotId=` de um link). `slot` é o
 * `GET /slots/:id`: null quando a API diz que não existe (removido). `submit` é o texto do
 * protótipo (NewReservation.dc.html:50); `link`, o mesmo fato sem o "acabou de".
 */
export function describeLostSlot(
  slot: PublicSlotResponse | null,
  now: Date,
  origin: 'submit' | 'link',
): { title: string; detail: string } {
  if (!slot)
    return { title: 'Este horário foi removido da agenda.', detail: 'Escolha outro horário.' };
  const { resource } = slot;
  const time = formatTime(slot.startsAt);
  if (new Date(slot.startsAt).getTime() <= now.getTime()) {
    return {
      title: `O horário das ${time} ${of(resource.type)} ${resource.name} já começou.`,
      detail: 'Escolha outro horário.',
    };
  }
  const when = origin === 'submit' ? 'acabou de ser' : 'já foi';
  return {
    title: `${resourceArticle(resource.type)} ${resource.name} das ${time} ${when} ${confirmed(resource.type)} para outra reserva.`,
    detail: 'Escolha outro horário. Os horários abaixo já estão atualizados.',
  };
}

export type ApiFailure = {
  status: number;
  code: string;
  message: string;
  fields?: { field: string; message: string }[];
};

export type CreateFailure =
  | { kind: 'unauthenticated' }
  | {
      kind: 'state';
      fieldErrors?: FieldErrors;
      banner?: CreateBanner;
      /**
       * A API deu resposta definitiva (4xx guardado pela idempotência): a próxima tentativa, com
       * outros dados, precisa de outra chave, senão volta IDEMPOTENCY_KEY_REUSED. Em falha de rede
       * ou 5xx a reserva pode ter sido criada: a mesma chave faz o retry devolver a mesma reserva.
       */
      rotateKey: boolean;
      /** O horário escolhido não dá mais: a tela recarrega os horários do dia. */
      slotLost: boolean;
    };

const RETRY_SAFE_MESSAGE =
  'Não foi possível confirmar o envio. Tente de novo: repetir não cria reserva duplicada.';

const SLOT_LOST: ReadonlySet<string> = new Set([
  ErrorCode.SLOT_NOT_AVAILABLE,
  ErrorCode.SLOT_ALREADY_STARTED,
  ErrorCode.SLOT_NOT_FOUND,
]);
/** Respostas que não foram guardadas pela idempotência: a mesma chave continua valendo. */
const KEEP_KEY: ReadonlySet<string> = new Set([
  ErrorCode.CONCURRENT_OPERATION,
  ErrorCode.RATE_LIMITED,
]);

const IDEMPOTENCY_REUSED_MESSAGE = 'Este formulário já foi enviado. Revise os dados e envie de novo.';

/** Erro do POST /reservations → o que a tela mostra (banner, erro por campo) e o que fazer com a chave. */
export function describeCreateFailure(error: ApiFailure): CreateFailure {
  if (error.code === 'NETWORK_ERROR' || error.code === 'INVALID_RESPONSE' || error.status >= 500) {
    return {
      kind: 'state',
      banner: { code: error.code, message: RETRY_SAFE_MESSAGE },
      rotateKey: false,
      slotLost: false,
    };
  }
  if (error.status === 401) return { kind: 'unauthenticated' };

  const rotateKey = !KEEP_KEY.has(error.code);
  const slotLost = SLOT_LOST.has(error.code);
  const fieldErrors: FieldErrors = {};
  const unknown: string[] = [];
  for (const { field, message } of error.fields ?? []) {
    if (isField(field)) fieldErrors[field] ??= message;
    else unknown.push(message);
  }
  if (Object.keys(fieldErrors).length > 0 && unknown.length === 0) {
    return { kind: 'state', fieldErrors, rotateKey, slotLost };
  }
  return {
    kind: 'state',
    ...(Object.keys(fieldErrors).length > 0 && { fieldErrors }),
    banner: {
      code: error.code,
      message:
        error.code === ErrorCode.IDEMPOTENCY_KEY_REUSED
          ? IDEMPOTENCY_REUSED_MESSAGE
          : (unknown[0] ?? error.message),
    },
    rotateKey,
    slotLost,
  };
}
