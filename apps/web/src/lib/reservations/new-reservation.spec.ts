import type { PublicSlotResponse, ResourceResponse, SlotResponse } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import {
  availabilityLine,
  capacityOverflow,
  dayChipLabel,
  dayLabel,
  describeCreateFailure,
  describeLostSlot,
  newReservationHref,
  parseNewParams,
  readCreateForm,
  resourceSubtitle,
  slotChoices,
  sortResources,
  validateCreate,
  type CreateValues,
} from './new-reservation';

const SLOT_ID = '6f1c2a5e-8b1d-4c3a-9e2f-1a2b3c4d5e6f';
const VALID_CPF = '529.982.247-25';

const resource = (over: Partial<ResourceResponse> = {}): ResourceResponse => ({
  id: 'r-aurora',
  slug: 'sala-vip-aurora',
  name: 'Sala VIP Aurora',
  type: 'VIP_LOUNGE',
  capacity: 12,
  capacityLabel: null,
  location: 'Terminal 1, piso superior',
  description: '',
  amenities: [],
  coverImage: '/resources/aurora.jpg',
  gallery: [],
  ...over,
});
const AURORA = resource();
const BOREAL = resource({ id: 'r-boreal', name: 'Sala VIP Boreal', capacity: 6 });
const AUSTRAL = resource({ id: 'r-austral', name: 'Sala VIP Austral', capacity: 20 });
const GATE_E2 = resource({ id: 'r-e2', name: 'Gate E2', type: 'GATE', capacity: 16 });
const GATE_E1 = resource({ id: 'r-e1', name: 'Gate E1', type: 'GATE', capacity: 16 });
const HANGAR = resource({
  id: 'r-h3',
  name: 'Hangar 3',
  type: 'HANGAR',
  capacity: null,
  capacityLabel: '1 aeronave',
  location: 'Pátio sul',
});
const FUEL = resource({
  id: 'r-fuel',
  name: 'Abastecimento Jet A-1',
  type: 'FUEL',
  capacity: null,
});

const values = (over: Partial<CreateValues> = {}): CreateValues => ({
  slotId: SLOT_ID,
  partySize: 3,
  fullName: 'Beatriz Nogueira',
  document: VALID_CPF,
  email: 'beatriz@nogueira.aero',
  aircraftRegistration: 'pr-bng',
  notes: 'Chegada prevista 15:45.',
  ...over,
});

describe('readCreateForm', () => {
  it('lê os campos do formulário com os nomes do contrato', () => {
    const data = new FormData();
    data.set('idempotencyKey', 'k-123456789');
    data.set('date', '2026-12-17');
    data.set('slotId', SLOT_ID);
    data.set('partySize', '4');
    data.set('passenger.fullName', '  Beatriz  ');
    data.set('passenger.document', VALID_CPF);
    data.set('passenger.email', 'b@x.aero');
    data.set('passenger.aircraftRegistration', '');
    data.set('notes', '');
    expect(readCreateForm(data)).toEqual({
      idempotencyKey: 'k-123456789',
      date: '2026-12-17',
      values: {
        slotId: SLOT_ID,
        partySize: 4,
        fullName: '  Beatriz  ',
        document: VALID_CPF,
        email: 'b@x.aero',
        aircraftRegistration: '',
        notes: '',
      },
    });
  });

  it('sem partySize (hangar, serviço) o valor fica ausente', () => {
    const data = new FormData();
    data.set('slotId', SLOT_ID);
    expect(readCreateForm(data).values.partySize).toBeUndefined();
  });
});

describe('validateCreate', () => {
  it('entrada válida vira o corpo do contrato: opcionais vazios saem, matrícula em maiúsculas', () => {
    const result = validateCreate(values({ notes: '   ' }));
    expect(result).toEqual({
      ok: true,
      body: {
        slotId: SLOT_ID,
        partySize: 3,
        passenger: {
          fullName: 'Beatriz Nogueira',
          document: VALID_CPF,
          email: 'beatriz@nogueira.aero',
          aircraftRegistration: 'PR-BNG',
        },
      },
    });
  });

  it('erros por campo com as mensagens do contrato, inclusive CPF inválido', () => {
    const result = validateCreate(
      values({
        document: '12.345.678',
        email: 'beatriz@',
        fullName: 'B',
        aircraftRegistration: 'X',
      }),
    );
    expect(result).toEqual({
      ok: false,
      fieldErrors: {
        'passenger.fullName': 'O nome precisa ter ao menos 2 caracteres.',
        'passenger.document': 'Informe o CPF completo (11 dígitos) ou o número do passaporte.',
        'passenger.email': 'Informe um e-mail válido.',
        'passenger.aircraftRegistration': 'Matrícula inválida. Use o formato PR-ABC ou PR-ABCD.',
      },
    });
  });

  it('sem horário escolhido pede o horário (não "Identificador inválido.")', () => {
    const result = validateCreate(values({ slotId: '' }));
    expect(result).toEqual({ ok: false, fieldErrors: { slotId: 'Escolha um horário.' } });
  });
});

describe('capacityOverflow', () => {
  it('dentro da capacidade, ou recurso sem capacidade: nada', () => {
    expect(capacityOverflow(AURORA, 12, [AURORA])).toBeNull();
    expect(capacityOverflow(HANGAR, 30, [HANGAR])).toBeNull();
  });

  it('acima: nomeia o limite e a alternativa do mesmo tipo que comporta (MobileNew.dc.html:60)', () => {
    expect(capacityOverflow(AURORA, 13, [AURORA, BOREAL, AUSTRAL])).toBe(
      'A Sala VIP Aurora recebe até 12 pessoas. Reduza o grupo ou escolha a Sala VIP Austral (até 20).',
    );
  });

  it('sem alternativa do mesmo tipo que comporte: só reduzir', () => {
    expect(capacityOverflow(GATE_E2, 17, [GATE_E1, GATE_E2])).toBe(
      'O Gate E2 recebe até 16 pessoas. Reduza o grupo.',
    );
  });
});

describe('slotChoices', () => {
  const slot = (id: string, start: string, end: string, available: boolean): SlotResponse => ({
    id,
    resourceId: 'r-aurora',
    startsAt: start,
    endsAt: end,
    available,
  });
  const slots = [
    slot('s2', '2026-12-17T18:00:00.000Z', '2026-12-17T19:00:00.000Z', true),
    slot('s1', '2026-12-17T16:00:00.000Z', '2026-12-17T17:00:00.000Z', true),
    slot('s3', '2026-12-17T20:00:00.000Z', '2026-12-17T21:00:00.000Z', false),
    {
      ...slot('x', '2026-12-17T16:00:00.000Z', '2026-12-17T17:00:00.000Z', true),
      resourceId: 'other',
    },
  ];

  it('só os do recurso, em ordem, em São Paulo, com a nota do protótipo', () => {
    expect(slotChoices(slots, 'r-aurora', 's2')).toEqual([
      {
        id: 's1',
        label: '13:00–14:00',
        start: '13:00',
        taken: false,
        selected: false,
        note: 'Disponível',
      },
      {
        id: 's2',
        label: '15:00–16:00',
        start: '15:00',
        taken: false,
        selected: true,
        note: 'Selecionado',
      },
      {
        id: 's3',
        label: '17:00–18:00',
        start: '17:00',
        taken: true,
        selected: false,
        note: 'Já confirmado',
      },
    ]);
  });

  it('um horário ocupado nunca aparece selecionado', () => {
    expect(slotChoices(slots, 'r-aurora', 's3').find((c) => c.id === 's3')?.selected).toBe(false);
  });
});

describe('availabilityLine', () => {
  const today = '2026-12-17';
  it('hoje: "N horários livres hoje" (NewReservation.dc.html:85)', () => {
    expect(availabilityLine(AURORA, 2, 1, { date: today, today, variant: 'desktop' })).toEqual({
      text: '2 horários livres hoje',
      tone: 'ok',
    });
    expect(availabilityLine(AURORA, 1, 1, { date: today, today, variant: 'desktop' }).text).toBe(
      '1 horário livre hoje',
    );
    expect(availabilityLine(AURORA, 0, 1, { date: today, today, variant: 'desktop' })).toEqual({
      text: 'Sem horários hoje',
      tone: 'bad',
    });
  });

  it('outro dia diz qual', () => {
    expect(
      availabilityLine(AURORA, 3, 1, { date: '2026-12-18', today, variant: 'desktop' }).text,
    ).toBe('3 horários livres em 18 dez');
  });

  it('celular sem "hoje" (MobileNew.dc.html:97)', () => {
    expect(availabilityLine(AURORA, 2, 1, { date: today, today, variant: 'mobile' }).text).toBe(
      '2 horários livres',
    );
  });

  it('grupo maior que a capacidade: "Pequena para N pessoas" (NewReservation.dc.html:165)', () => {
    expect(availabilityLine(BOREAL, 3, 7, { date: today, today, variant: 'desktop' })).toEqual({
      text: 'Pequena para 7 pessoas',
      tone: 'bad',
      dim: true,
    });
  });
});

describe('resourceSubtitle', () => {
  it('desktop: tipo e local; serviço não conta pessoas', () => {
    expect(resourceSubtitle(AURORA, 'desktop')).toBe('Sala VIP, Terminal 1, piso superior');
    expect(resourceSubtitle(FUEL, 'desktop')).toBe('Serviço, não conta pessoas');
  });
  it('celular: tipo e capacidade (MobileNew.dc.html:97,109)', () => {
    expect(resourceSubtitle(AURORA, 'mobile')).toBe('Sala VIP, até 12 pessoas');
    expect(resourceSubtitle(HANGAR, 'mobile')).toBe('Hangar, 1 aeronave');
    expect(resourceSubtitle(FUEL, 'mobile')).toBe('Serviço, não conta pessoas');
  });
});

describe('sortResources', () => {
  it('agrupa por tipo na ordem do protótipo e por nome dentro do tipo', () => {
    expect(
      sortResources([FUEL, HANGAR, GATE_E2, BOREAL, GATE_E1, AURORA]).map((r) => r.id),
    ).toEqual(['r-aurora', 'r-boreal', 'r-e1', 'r-e2', 'r-h3', 'r-fuel']);
  });
});

describe('rótulos de dia', () => {
  it('"17 dez" e "Qui, 17 dez" no fuso de São Paulo', () => {
    expect(dayLabel('2026-12-17')).toBe('17 dez');
    expect(dayChipLabel('2026-12-17')).toBe('Qui, 17 dez');
  });
});

describe('parâmetros da URL', () => {
  it('lê só o que é válido', () => {
    expect(
      parseNewParams({
        date: '2026-12-18',
        slotId: SLOT_ID,
        resourceId: 'r-aurora',
        step: 'resource',
      }),
    ).toEqual({ date: '2026-12-18', slotId: SLOT_ID, resourceId: 'r-aurora', step: 'resource' });
    expect(parseNewParams({ date: '2026-02-30', slotId: 'nope', step: 'x' })).toEqual({});
    expect(parseNewParams({ date: ['2026-12-18', '2026-12-19'] })).toEqual({});
  });

  it('monta a URL sem os vazios', () => {
    expect(newReservationHref({})).toBe('/reservations/new');
    expect(newReservationHref({ date: '2026-12-18', resourceId: 'r-1', step: 'resource' })).toBe(
      '/reservations/new?date=2026-12-18&resourceId=r-1&step=resource',
    );
  });
});

describe('describeLostSlot', () => {
  const now = new Date('2026-12-17T15:00:00.000Z'); // 12:00 em São Paulo
  const lost = (over: Partial<PublicSlotResponse> = {}): PublicSlotResponse => ({
    id: SLOT_ID,
    resourceId: GATE_E2.id,
    startsAt: '2026-12-17T17:30:00.000Z',
    endsAt: '2026-12-17T18:30:00.000Z',
    available: false,
    resource: GATE_E2,
    ...over,
  });

  it('409 no envio: o texto do protótipo (NewReservation.dc.html:50)', () => {
    expect(describeLostSlot(lost(), now, 'submit')).toEqual({
      title: 'O Gate E2 das 14:30 acabou de ser confirmado para outra reserva.',
      detail: 'Escolha outro horário. Os horários abaixo já estão atualizados.',
    });
  });

  it('concorda em gênero com o recurso', () => {
    expect(describeLostSlot(lost({ resource: AURORA }), now, 'submit').title).toBe(
      'A Sala VIP Aurora das 14:30 acabou de ser confirmada para outra reserva.',
    );
  });

  it('vindo de um link (?slotId): "já foi confirmado"', () => {
    expect(describeLostSlot(lost(), now, 'link').title).toBe(
      'O Gate E2 das 14:30 já foi confirmado para outra reserva.',
    );
  });

  it('horário que já começou', () => {
    expect(describeLostSlot(lost({ startsAt: '2026-12-17T14:00:00.000Z' }), now, 'link')).toEqual({
      title: 'O horário das 11:00 do Gate E2 já começou.',
      detail: 'Escolha outro horário.',
    });
  });

  it('removido (404)', () => {
    expect(describeLostSlot(null, now, 'link')).toEqual({
      title: 'Este horário foi removido da agenda.',
      detail: 'Escolha outro horário.',
    });
  });
});

describe('describeCreateFailure', () => {
  const err = (
    status: number,
    code: string,
    message: string,
    fields?: { field: string; message: string }[],
  ) => ({
    status,
    code,
    message,
    ...(fields && { fields }),
  });

  it('rede, 5xx e resposta inesperada: banner e a MESMA chave (o retry não duplica)', () => {
    for (const e of [
      err(0, 'NETWORK_ERROR', 'x'),
      err(503, 'INTERNAL_ERROR', 'x'),
      err(200, 'INVALID_RESPONSE', 'x'),
    ]) {
      const out = describeCreateFailure(e);
      expect(out).toMatchObject({ kind: 'state', rotateKey: false, slotLost: false });
      expect(out.kind === 'state' && out.banner?.message).toBe(
        'Não foi possível confirmar o envio. Tente de novo: repetir não cria reserva duplicada.',
      );
    }
  });

  it('401 vai para o login', () => {
    expect(describeCreateFailure(err(401, 'TOKEN_EXPIRED', 'x'))).toEqual({
      kind: 'unauthenticated',
    });
  });

  it('409 SLOT_NOT_AVAILABLE: banner com a mensagem da API, horário perdido, chave nova', () => {
    expect(
      describeCreateFailure(
        err(409, 'SLOT_NOT_AVAILABLE', 'Este horário não está mais disponível.'),
      ),
    ).toEqual({
      kind: 'state',
      banner: { code: 'SLOT_NOT_AVAILABLE', message: 'Este horário não está mais disponível.' },
      rotateKey: true,
      slotLost: true,
    });
  });

  it('422 com fields vira erro por campo (R7 no partySize)', () => {
    expect(
      describeCreateFailure(
        err(422, 'PARTY_SIZE_EXCEEDS_CAPACITY', 'Gate E2 recebe até 16 pessoas.', [
          { field: 'partySize', message: 'Gate E2 recebe até 16 pessoas.' },
        ]),
      ),
    ).toEqual({
      kind: 'state',
      fieldErrors: { partySize: 'Gate E2 recebe até 16 pessoas.' },
      rotateKey: true,
      slotLost: false,
    });
  });

  it('campo desconhecido não some: vai para o banner', () => {
    const out = describeCreateFailure(
      err(422, 'VALIDATION_ERROR', 'Dados inválidos.', [
        { field: 'Idempotency-Key', message: 'Use de 8 a 128.' },
      ]),
    );
    expect(out).toEqual({
      kind: 'state',
      banner: { code: 'VALIDATION_ERROR', message: 'Use de 8 a 128.' },
      rotateKey: true,
      slotLost: false,
    });
  });

  it('403 vira banner', () => {
    expect(describeCreateFailure(err(403, 'FORBIDDEN_ACTION', 'Seu papel não permite.'))).toEqual({
      kind: 'state',
      banner: { code: 'FORBIDDEN_ACTION', message: 'Seu papel não permite.' },
      rotateKey: true,
      slotLost: false,
    });
  });

  it('em andamento e rate limit mantêm a chave', () => {
    expect(describeCreateFailure(err(409, 'CONCURRENT_OPERATION', 'Em andamento.'))).toMatchObject({
      rotateKey: false,
    });
    expect(describeCreateFailure(err(429, 'RATE_LIMITED', 'Muitas tentativas.'))).toMatchObject({
      rotateKey: false,
    });
  });

  it('chave de idempotência reutilizada mostra texto amigável e gira a chave', () => {
    const out = describeCreateFailure(
      err(409, 'IDEMPOTENCY_KEY_REUSED', 'A chave de idempotência já foi usada com outro corpo.'),
    );
    expect(out).toEqual({
      kind: 'state',
      banner: {
        code: 'IDEMPOTENCY_KEY_REUSED',
        message: 'Este formulário já foi enviado. Revise os dados e envie de novo.',
      },
      rotateKey: true,
      slotLost: false,
    });
  });

  it('horário que começou ou sumiu também é horário perdido', () => {
    expect(describeCreateFailure(err(422, 'SLOT_ALREADY_STARTED', 'x'))).toMatchObject({
      slotLost: true,
    });
    expect(describeCreateFailure(err(404, 'SLOT_NOT_FOUND', 'x'))).toMatchObject({
      slotLost: true,
    });
  });
});
