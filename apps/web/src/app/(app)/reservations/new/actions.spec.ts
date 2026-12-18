import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import type { CreateState } from '@/lib/reservations/new-reservation';

const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));
const getSessionMock = vi.fn();
vi.mock('@/lib/auth/session', () => ({ getSession: () => getSessionMock() }));
const revalidateTag = vi.fn();
const revalidatePath = vi.fn();
vi.mock('next/cache', () => ({
  revalidateTag: (tag: string) => revalidateTag(tag),
  revalidatePath: (path: string) => revalidatePath(path),
}));
class RedirectSignal extends Error {
  constructor(readonly to: string) {
    super(`NEXT_REDIRECT:${to}`);
  }
}
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new RedirectSignal(to);
  },
  unstable_rethrow: (error: unknown) => {
    if (error instanceof RedirectSignal) throw error;
  },
}));

import { createReservationAction, loadDaySlotsAction } from './actions';

const SLOT_ID = '6f1c2a5e-8b1d-4c3a-9e2f-1a2b3c4d5e6f';
const KEY = '0b7c1f9e-2a44-4c1e-9d55-7f3a1e2b9c01';
const VALID_CPF = '529.982.247-25';
const TOKEN = 'at.jwt.value';

const GATE_E2 = {
  id: 'r-e2',
  slug: 'gate-e2',
  name: 'Gate E2',
  type: 'GATE',
  capacity: 16,
  capacityLabel: null,
  location: 'Terminal 1, pier leste',
  description: '',
  amenities: [],
  coverImage: '/r/e2.jpg',
  gallery: [],
};

function form(over: Record<string, string> = {}) {
  const fields: Record<string, string> = {
    idempotencyKey: KEY,
    date: '2099-12-17',
    slotId: SLOT_ID,
    partySize: '3',
    'passenger.fullName': 'Beatriz Nogueira',
    'passenger.document': VALID_CPF,
    'passenger.email': 'beatriz@nogueira.aero',
    'passenger.aircraftRegistration': 'PR-BNG',
    notes: '',
    ...over,
  };
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
}

const initial: CreateState = { idempotencyKey: KEY };

async function run(data: FormData, prev: CreateState = initial) {
  try {
    return { state: await createReservationAction(prev, data) };
  } catch (error) {
    if (error instanceof RedirectSignal) return { redirectedTo: error.to };
    throw error;
  }
}

/** POST /reservations: a 1ª chamada; as outras são as leituras de slots depois de um 409. */
const postCall = () => apiFetchMock.mock.calls.find(([, options]) => options?.method === 'POST');

beforeEach(() => {
  apiFetchMock.mockReset();
  getSessionMock.mockReset();
  getSessionMock.mockResolvedValue({
    userId: 'u1',
    role: 'AGENT',
    name: 'Marina',
    accessToken: TOKEN,
  });
  revalidateTag.mockReset();
  revalidatePath.mockReset();
});

describe('createReservationAction: validação', () => {
  it('entrada inválida dá erros por campo (CPF inválido incluso) e não chama a API', async () => {
    const { state } = await run(
      form({ 'passenger.document': '12.345.678', 'passenger.email': 'x' }),
    );
    expect(state?.fieldErrors).toEqual({
      'passenger.document': 'Informe o CPF completo (11 dígitos) ou o número do passaporte.',
      'passenger.email': 'Informe um e-mail válido.',
    });
    expect(state?.idempotencyKey).toBe(KEY);
    expect(state?.values?.document).toBe('12.345.678');
    expect(apiFetchMock).not.toHaveBeenCalled();
  });
});

describe('createReservationAction: envio', () => {
  it('manda o corpo do contrato com o token e a Idempotency-Key do campo oculto', async () => {
    apiFetchMock.mockResolvedValueOnce({ id: 'res-1' });
    await run(form());
    expect(apiFetchMock).toHaveBeenCalledTimes(1);
    const [path, options] = postCall()!;
    expect(path).toBe('/reservations');
    expect(options).toMatchObject({
      method: 'POST',
      accessToken: TOKEN,
      idempotencyKey: KEY,
      cache: 'no-store',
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

  it('sucesso revalida slots e a listagem e vai para o detalhe da reserva nova', async () => {
    apiFetchMock.mockResolvedValueOnce({ id: 'res-42' });
    const { redirectedTo } = await run(form());
    expect(revalidateTag).toHaveBeenCalledWith('slots');
    expect(revalidatePath).toHaveBeenCalledWith('/reservations');
    expect(redirectedTo).toBe('/reservations/res-42');
  });

  it('chave ausente ou fora do formato: gera uma no servidor (a API recusaria a do cliente)', async () => {
    apiFetchMock.mockResolvedValueOnce({ id: 'res-1' });
    await run(form({ idempotencyKey: 'x' }));
    expect(postCall()![1].idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('sem sessão vai para o login como sessão expirada, voltando para a nova reserva', async () => {
    getSessionMock.mockResolvedValueOnce(null);
    const { redirectedTo } = await run(form());
    expect(redirectedTo).toBe('/login?reason=expired&next=%2Freservations%2Fnew');
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('401 da API também vai para o login', async () => {
    apiFetchMock.mockRejectedValueOnce(
      new ApiError({ status: 401, code: 'TOKEN_EXPIRED', message: 'x' }),
    );
    const { redirectedTo } = await run(form());
    expect(redirectedTo).toBe('/login?reason=expired&next=%2Freservations%2Fnew');
  });
});

describe('createReservationAction: erros da API', () => {
  it('409 SLOT_NOT_AVAILABLE: banner com a mensagem da API e o texto do protótipo, horários do dia recarregados, chave nova', async () => {
    apiFetchMock.mockImplementation(async (path: string, options: { method?: string }) => {
      if (options.method === 'POST') {
        throw new ApiError({
          status: 409,
          code: 'SLOT_NOT_AVAILABLE',
          message: 'Este horário não está mais disponível.',
        });
      }
      if (path === `/slots/${SLOT_ID}`) {
        return {
          id: SLOT_ID,
          resourceId: 'r-e2',
          startsAt: '2099-12-17T17:30:00.000Z',
          endsAt: '2099-12-17T18:30:00.000Z',
          available: false,
          resource: GATE_E2,
        };
      }
      if (path.startsWith('/slots?')) {
        return [
          {
            id: SLOT_ID,
            resourceId: 'r-e2',
            startsAt: '2099-12-17T17:30:00.000Z',
            endsAt: '2099-12-17T18:30:00.000Z',
            available: false,
          },
        ];
      }
      throw new Error(`inesperado: ${path}`);
    });
    const { state } = await run(form());
    expect(state?.banner).toEqual({
      code: 'SLOT_NOT_AVAILABLE',
      message: 'Este horário não está mais disponível.',
      title: 'O Gate E2 das 14:30 acabou de ser confirmado para outra reserva.',
      detail: 'Escolha outro horário. Os horários abaixo já estão atualizados.',
    });
    expect(state?.daySlots?.date).toBe('2099-12-17');
    expect(state?.daySlots?.slots).toHaveLength(1);
    expect(state?.daySlots?.slots[0]?.available).toBe(false);
    // As leituras depois do 409 não usam o cache compartilhado (precisam do estado de agora).
    const reads = apiFetchMock.mock.calls.filter(([, o]) => o.method !== 'POST');
    for (const [, options] of reads) expect(options).toMatchObject({ cache: 'no-store' });
    expect(reads.find(([p]) => p.startsWith('/slots?'))![0]).toBe(
      '/slots?date=2099-12-17&availability=all',
    );
    expect(revalidateTag).toHaveBeenCalledWith('slots');
    expect(state?.idempotencyKey).not.toBe(KEY);
    expect(state?.values?.fullName).toBe('Beatriz Nogueira');
  });

  it('409 e as leituras de apoio falham: fica o banner com a mensagem da API', async () => {
    apiFetchMock.mockImplementation(async (_path: string, options: { method?: string }) => {
      if (options.method === 'POST') {
        throw new ApiError({
          status: 409,
          code: 'SLOT_NOT_AVAILABLE',
          message: 'Este horário não está mais disponível.',
        });
      }
      throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' });
    });
    const { state } = await run(form());
    expect(state?.banner).toEqual({
      code: 'SLOT_NOT_AVAILABLE',
      message: 'Este horário não está mais disponível.',
    });
    expect(state?.daySlots).toBeUndefined();
  });

  it('422 com fields vira erro por campo (R7 no partySize) e chave nova', async () => {
    apiFetchMock.mockRejectedValueOnce(
      new ApiError({
        status: 422,
        code: 'PARTY_SIZE_EXCEEDS_CAPACITY',
        message: 'Gate E2 recebe até 16 pessoas.',
        fields: [{ field: 'partySize', message: 'Gate E2 recebe até 16 pessoas.' }],
      }),
    );
    const { state } = await run(form({ partySize: '17' }));
    expect(state?.fieldErrors).toEqual({ partySize: 'Gate E2 recebe até 16 pessoas.' });
    expect(state?.banner).toBeUndefined();
    expect(state?.idempotencyKey).not.toBe(KEY);
  });

  it('403 vira banner', async () => {
    apiFetchMock.mockRejectedValueOnce(
      new ApiError({
        status: 403,
        code: 'FORBIDDEN_ACTION',
        message: 'Seu papel não permite esta ação.',
      }),
    );
    const { state } = await run(form());
    expect(state?.banner).toEqual({
      code: 'FORBIDDEN_ACTION',
      message: 'Seu papel não permite esta ação.',
    });
  });

  it('falha de rede: banner e a MESMA chave, para o retry devolver a mesma reserva', async () => {
    apiFetchMock.mockRejectedValueOnce(
      new ApiError({
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'Não foi possível falar com o servidor.',
      }),
    );
    const { state } = await run(form());
    expect(state?.banner?.code).toBe('NETWORK_ERROR');
    expect(state?.idempotencyKey).toBe(KEY);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});

describe('loadDaySlotsAction', () => {
  it('data inválida não chama a API', async () => {
    expect(await loadDaySlotsAction('2026-02-30')).toEqual({ ok: false });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('lê os horários do dia (todos, com os ocupados) no cache público e tira os que já começaram', async () => {
    apiFetchMock.mockResolvedValueOnce([
      {
        id: 'a',
        resourceId: 'r',
        startsAt: '2000-01-01T10:00:00.000Z',
        endsAt: '2000-01-01T11:00:00.000Z',
        available: true,
      },
      {
        id: 'b',
        resourceId: 'r',
        startsAt: '2099-12-18T10:00:00.000Z',
        endsAt: '2099-12-18T11:00:00.000Z',
        available: false,
      },
    ]);
    const result = await loadDaySlotsAction('2099-12-18');
    expect(apiFetchMock).toHaveBeenCalledWith(
      '/slots?date=2099-12-18&availability=all',
      expect.objectContaining({ next: { revalidate: 60, tags: ['slots'] } }),
    );
    expect(apiFetchMock.mock.calls[0]![1].accessToken).toBeUndefined();
    expect(result).toMatchObject({ ok: true, day: { date: '2099-12-18' } });
    expect(result.ok && result.day.slots.map((s) => s.id)).toEqual(['b']);
  });

  it('sem sessão não lê', async () => {
    getSessionMock.mockResolvedValueOnce(null);
    expect(await loadDaySlotsAction('2099-12-18')).toEqual({ ok: false });
  });

  it('API fora: ok false', async () => {
    apiFetchMock.mockRejectedValueOnce(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' }),
    );
    expect(await loadDaySlotsAction('2099-12-18')).toEqual({ ok: false });
  });
});
