import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicSearch } from './search';

const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));

import { getPublicAvailability, periodMatches } from './availability';

const NOW = new Date('2026-12-17T15:00:00.000Z'); // 12:00 em São Paulo
const TODAY = '2026-12-17';

const resource = (id: string, type: string, capacity: number | null) => ({
  id,
  slug: id,
  name: id.toUpperCase(),
  type,
  capacity,
  capacityLabel: null,
  location: 'Terminal 1',
  description: '',
  amenities: [],
  coverImage: '/nao-existe.jpg',
  gallery: [],
});
const RESOURCES = [
  resource('fuel', 'FUEL', null),
  resource('gate', 'GATE', 16),
  resource('vip', 'VIP_LOUNGE', 8),
  resource('hangar', 'HANGAR', null),
  resource('cat', 'CATERING', null),
];
// Horários em UTC; São Paulo = UTC-3.
const slot = (resourceId: string, startUtc: string, id = `${resourceId}-${startUtc}`) => ({
  id,
  resourceId,
  startsAt: `${startUtc}:00.000Z`,
  endsAt: `${startUtc}:00.000Z`,
  available: true,
});

type Days = Record<string, ReturnType<typeof slot>[]>;
function mockApi(days: Days) {
  apiFetchMock.mockImplementation(async (path: string) => {
    if (path === '/resources') return RESOURCES;
    const date = new URL(path, 'http://x').searchParams.get('date') as string;
    return days[date] ?? [];
  });
}
const search = (over: Partial<PublicSearch> = {}): PublicSearch => ({
  type: 'ALL',
  date: TODAY,
  period: 'any',
  people: 2,
  ...over,
});
const slotCalls = () => apiFetchMock.mock.calls.filter(([p]) => String(p).startsWith('/slots'));

beforeEach(() => apiFetchMock.mockReset());

describe('periodMatches', () => {
  it('22:30 de Brasília (01:30Z do dia seguinte) é noite, não manhã', () => {
    const iso = '2026-12-18T01:30:00.000Z';
    expect(periodMatches(iso, 'night')).toBe(true);
    expect(periodMatches(iso, 'morning')).toBe(false);
  });

  it('início inclusivo e fim exclusivo; any aceita tudo', () => {
    expect(periodMatches('2026-12-17T09:00:00.000Z', 'morning')).toBe(true); // 06:00
    expect(periodMatches('2026-12-17T14:59:00.000Z', 'morning')).toBe(true); // 11:59
    expect(periodMatches('2026-12-17T15:00:00.000Z', 'morning')).toBe(false); // 12:00
    expect(periodMatches('2026-12-17T15:00:00.000Z', 'afternoon')).toBe(true);
    expect(periodMatches('2026-12-17T21:00:00.000Z', 'afternoon')).toBe(false); // 18:00
    expect(periodMatches('2026-12-17T21:00:00.000Z', 'night')).toBe(true);
    expect(periodMatches('2026-12-17T08:59:00.000Z', 'morning')).toBe(false); // 05:59
    expect(periodMatches('2026-12-17T08:59:00.000Z', 'any')).toBe(true);
  });
});

describe('getPublicAvailability: agrupamento', () => {
  it('grupos na ordem VIP, GATE, HANGAR, SERV; SERV junta FUEL, CATERING e HANDLING', async () => {
    mockApi({});
    const { groups } = await getPublicAvailability(search(), NOW);
    expect(groups.map((g) => g.key)).toEqual(['VIP', 'GATE', 'HANGAR', 'SERV']);
    expect(groups[3]!.resources.map((c) => c.resource.id)).toEqual(['fuel', 'cat']);
  });

  it('tipo filtra o grupo; horários vêm formatados em São Paulo e ordenados', async () => {
    mockApi({ [TODAY]: [slot('gate', '2026-12-17T20:00'), slot('gate', '2026-12-17T17:30')] });
    const { groups } = await getPublicAvailability(search({ type: 'GATE' }), NOW);
    expect(groups.map((g) => g.key)).toEqual(['GATE']);
    expect(groups[0]!.resources[0]!.times.map((t) => t.time)).toEqual(['14:30', '17:00']);
  });

  it('o filtro de período esconde horários fora dele', async () => {
    mockApi({ [TODAY]: [slot('gate', '2026-12-17T17:30'), slot('gate', '2026-12-17T23:30')] });
    const { groups } = await getPublicAvailability(search({ type: 'GATE', period: 'night' }), NOW);
    expect(groups[0]!.resources[0]!.times.map((t) => t.time)).toEqual(['20:30']);
  });

  it('pessoas=30 esmaece todo recurso com capacity e nunca os sem capacity, e os horários continuam', async () => {
    mockApi({ [TODAY]: RESOURCES.map((r) => slot(r.id, '2026-12-17T20:00')) });
    const { groups } = await getPublicAvailability(search({ people: 30 }), NOW);
    const cards = groups.flatMap((g) => g.resources);
    for (const card of cards) {
      expect(card.overCapacity).toBe(card.resource.capacity !== null);
      expect(card.times).toHaveLength(1);
    }
    expect(cards.filter((c) => c.overCapacity).map((c) => c.resource.id)).toEqual(['vip', 'gate']);
  });

  it('a busca de horários não manda partySize (o esmaecimento é do web)', async () => {
    mockApi({});
    await getPublicAvailability(search({ people: 30 }), NOW);
    for (const [path, options] of slotCalls()) {
      expect(String(path)).toMatch(/^\/slots\?date=\d{4}-\d{2}-\d{2}&availability=free$/);
      expect(options.accessToken).toBeUndefined();
      expect(options.next?.tags).toEqual(['slots']);
    }
  });

  it('o card traz a foto resolvida e fetchedAt', async () => {
    mockApi({});
    const out = await getPublicAvailability(search({ type: 'VIP' }), NOW);
    expect(out.fetchedAt).toBe(NOW.toISOString());
    expect(out.groups[0]!.resources[0]!.photo).toMatchObject({ src: null, caption: 'VIP' });
  });
});

describe('getPublicAvailability: nextDay', () => {
  it('recurso sem horário hoje procura nos dias seguintes e para no primeiro com horário', async () => {
    mockApi({
      '2026-12-17': [slot('gate', '2026-12-17T20:00')],
      '2026-12-19': [slot('vip', '2026-12-19T12:00')],
    });
    const { groups } = await getPublicAvailability(search({ type: 'VIP' }), NOW);
    expect(groups[0]!.resources[0]!.nextDay).toEqual({ date: '2026-12-19', time: '09:00' });
    expect(slotCalls().map(([p]) => new URL(p, 'http://x').searchParams.get('date'))).toEqual([
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
    ]);
  });

  it('com horário hoje, nextDay é null e não há busca extra', async () => {
    mockApi({ [TODAY]: RESOURCES.map((r) => slot(r.id, '2026-12-17T20:00')) });
    const { groups } = await getPublicAvailability(search(), NOW);
    expect(groups.flatMap((g) => g.resources).every((c) => c.nextDay === null)).toBe(true);
    expect(slotCalls()).toHaveLength(1);
  });

  it('para quando todos os sem horário acharam; só 7 dias à frente no máximo', async () => {
    mockApi({
      '2026-12-18': [slot('gate', '2026-12-18T12:00')],
      '2026-12-20': [slot('vip', '2026-12-20T12:00'), slot('fuel', '2026-12-20T13:00')],
    });
    const { groups } = await getPublicAvailability(search({ type: 'GATE' }), NOW);
    expect(groups[0]!.resources[0]!.nextDay).toEqual({ date: '2026-12-18', time: '09:00' });
    expect(slotCalls()).toHaveLength(2); // hoje e o dia 18

    apiFetchMock.mockClear();
    mockApi({});
    const none = await getPublicAvailability(search({ type: 'GATE' }), NOW);
    expect(none.groups[0]!.resources[0]!.nextDay).toBeNull();
    expect(slotCalls()).toHaveLength(8); // hoje + 7
    expect(new URL(slotCalls().at(-1)![0], 'http://x').searchParams.get('date')).toBe('2026-12-24');
  });

  it('só os recursos sem horário continuam sendo procurados, uma chamada por dia', async () => {
    mockApi({
      [TODAY]: [slot('gate', '2026-12-17T20:00')],
      '2026-12-18': [slot('vip', '2026-12-18T12:00')],
      '2026-12-19': [slot('hangar', '2026-12-19T12:00'), slot('fuel', '2026-12-19T12:00')],
      '2026-12-21': [slot('cat', '2026-12-21T12:00')],
    });
    const { groups } = await getPublicAvailability(search(), NOW);
    const byId = Object.fromEntries(
      groups.flatMap((g) => g.resources).map((c) => [c.resource.id, c.nextDay?.date]),
    );
    expect(byId).toEqual({
      vip: '2026-12-18',
      gate: undefined,
      hangar: '2026-12-19',
      fuel: '2026-12-19',
      cat: '2026-12-21',
    });
    // hoje, 18, 19, 20 e 21: depois que "cat" achou no 21 não há mais ninguém pendente.
    expect(slotCalls()).toHaveLength(5);
  });

  it('o período também vale para o próximo dia', async () => {
    mockApi({
      '2026-12-18': [slot('vip', '2026-12-18T12:00')], // 09:00, manhã
      '2026-12-19': [slot('vip', '2026-12-19T22:00')], // 19:00, noite
    });
    const { groups } = await getPublicAvailability(search({ type: 'VIP', period: 'night' }), NOW);
    expect(groups[0]!.resources[0]!.nextDay).toEqual({ date: '2026-12-19', time: '19:00' });
  });
});

describe('getPublicAvailability: nextFree', () => {
  it('o horário livre mais cedo entre os recursos visíveis', async () => {
    mockApi({
      [TODAY]: [
        slot('gate', '2026-12-17T20:00', 's-late'),
        slot('vip', '2026-12-17T17:00', 's-early'),
      ],
    });
    const { nextFree } = await getPublicAvailability(search(), NOW);
    expect(nextFree).toMatchObject({
      slotId: 's-early',
      resourceId: 'vip',
      time: '14:00',
      date: TODAY,
    });
  });

  it('respeita o filtro de tipo e ignora horários que já começaram hoje', async () => {
    mockApi({
      [TODAY]: [
        slot('vip', '2026-12-17T14:00', 'started'), // 11:00, antes de agora
        slot('vip', '2026-12-17T18:00', 'vip-next'),
        slot('gate', '2026-12-17T16:00', 'gate-next'),
      ],
    });
    const gate = await getPublicAvailability(search({ type: 'GATE' }), NOW);
    expect(gate.nextFree?.slotId).toBe('gate-next');
    const all = await getPublicAvailability(search(), NOW);
    expect(all.nextFree?.slotId).toBe('gate-next');
    const vip = await getPublicAvailability(search({ type: 'VIP' }), NOW);
    expect(vip.nextFree?.slotId).toBe('vip-next');
  });

  it('dia buscado sem horário: cai no nextDay mais cedo (data, depois hora)', async () => {
    mockApi({
      '2026-12-19': [slot('gate', '2026-12-19T12:00', 'gate-19')],
      '2026-12-18': [
        slot('vip', '2026-12-18T20:00', 'vip-18'),
        slot('fuel', '2026-12-18T12:00', 'fuel-18'),
      ],
    });
    const { nextFree } = await getPublicAvailability(search(), NOW);
    expect(nextFree).toMatchObject({
      slotId: 'fuel-18',
      resourceId: 'fuel',
      date: '2026-12-18',
      time: '09:00',
      startsAt: '2026-12-18T12:00:00.000Z',
    });
  });

  it('o período vale para o mesmo dia e para o fallback', async () => {
    mockApi({
      [TODAY]: [slot('gate', '2026-12-17T17:30', 'gate-pm')], // 14:30, tarde
      '2026-12-18': [
        slot('vip', '2026-12-18T12:00', 'vip-am'),
        slot('vip', '2026-12-18T22:00', 'vip-night'),
      ],
    });
    const night = await getPublicAvailability(search({ period: 'night' }), NOW);
    expect(night.nextFree?.slotId).toBe('vip-night');
    const afternoon = await getPublicAvailability(search({ period: 'afternoon' }), NOW);
    expect(afternoon.nextFree?.slotId).toBe('gate-pm');
  });

  it('traz o fim do horário (endsAt e endTime) para o cartão do hero', async () => {
    mockApi({
      [TODAY]: [
        {
          id: 'vip-1',
          resourceId: 'vip',
          startsAt: '2026-12-17T16:00:00.000Z',
          endsAt: '2026-12-17T17:00:00.000Z',
          available: true,
        },
      ],
    });
    const { nextFree } = await getPublicAvailability(search(), NOW);
    expect(nextFree).toMatchObject({
      time: '13:00',
      endsAt: '2026-12-17T17:00:00.000Z',
      endTime: '14:00',
    });
  });

  it('pula recursos que não comportam o grupo (R6): pessoas=30 cai no hangar ou serviço', async () => {
    mockApi({
      [TODAY]: [
        slot('vip', '2026-12-17T16:00', 'vip-early'), // capacidade 8
        slot('gate', '2026-12-17T17:00', 'gate-mid'), // capacidade 16
        slot('hangar', '2026-12-17T19:00', 'hangar-late'), // sem capacidade em pessoas
      ],
    });
    const big = await getPublicAvailability(search({ people: 30 }), NOW);
    expect(big.nextFree?.slotId).toBe('hangar-late');
    const ten = await getPublicAvailability(search({ people: 10 }), NOW);
    expect(ten.nextFree?.slotId).toBe('gate-mid');
  });

  it('pessoas=30 só com salas e gates livres: null (também no fallback)', async () => {
    mockApi({
      [TODAY]: [slot('vip', '2026-12-17T16:00')],
      '2026-12-18': [slot('gate', '2026-12-18T16:00')],
    });
    const { nextFree, groups } = await getPublicAvailability(search({ people: 30 }), NOW);
    expect(nextFree).toBeNull();
    // Os cards continuam lá, esmaecidos, com os horários.
    const vip = groups.find((g) => g.key === 'VIP')!.resources[0]!;
    expect(vip.overCapacity).toBe(true);
    expect(vip.times).toHaveLength(1);
  });

  it('nada livre em 7 dias, null', async () => {
    mockApi({});
    expect((await getPublicAvailability(search(), NOW)).nextFree).toBeNull();
  });
});

describe('getPublicAvailability: sem dado de reserva (foco 5)', () => {
  it('só chama /resources e /slots?, nunca /reservations nem /slots/board', async () => {
    mockApi({ [TODAY]: [slot('gate', '2026-12-17T20:00')] });
    await getPublicAvailability(search(), NOW);
    expect(apiFetchMock.mock.calls.length).toBeGreaterThan(0);
    for (const [path] of apiFetchMock.mock.calls) {
      expect(String(path) === '/resources' || String(path).startsWith('/slots?')).toBe(true);
    }
  });
});
