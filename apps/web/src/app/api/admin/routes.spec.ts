import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Rotas do BFF das mutações do admin de slots (Ruling R14). Elas só conferem a origem, leem o
 * formulário, juntam o id do caminho e chamam a mutação de `lib/admin/slot-mutations` (testada à
 * parte); a resposta é o `AdminActionResult` em JSON, sem cache.
 */
const { calls, OK, mutation } = vi.hoisted(() => {
  const calls: Array<{ name: string; fields: Record<string, FormDataEntryValue> }> = [];
  const OK = { ok: true, href: '/admin/slots?date=2026-12-17&slot=s1' };
  const mutation = (name: string) => async (data: FormData) => {
    calls.push({ name, fields: Object.fromEntries(data.entries()) });
    return OK;
  };
  return { calls, OK, mutation };
});
vi.mock('@/lib/admin/slot-mutations', () => ({
  createSlot: mutation('createSlot'),
  removeSlot: mutation('removeSlot'),
  confirmRequest: mutation('confirmRequest'),
  checkIn: mutation('checkIn'),
  complete: mutation('complete'),
}));

import { POST as create } from './slots/route';
import { DELETE as remove } from './slots/[slotId]/route';
import { PATCH as transition } from './reservations/[reservationId]/[transition]/route';

const SAME = { 'sec-fetch-site': 'same-origin', host: 'web.test' };
const SLOT = '7d0c1f7e-4c2a-4b8e-9a51-2f0d3c4b5a61';
const RESV = 'c0000000-0000-4000-8000-000000000001';

function req(method: string, path: string, fields: Record<string, string>, headers = SAME) {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  return new Request(`http://web.test${path}`, { method, body, headers });
}
const params = <T>(value: T) => ({ params: Promise.resolve(value) });

beforeEach(() => {
  calls.length = 0;
});

describe('rotas do BFF do admin de slots', () => {
  it('POST /api/admin/slots: cria com os campos do formulário; JSON sem cache', async () => {
    const res = await create(
      req('POST', '/api/admin/slots', {
        date: '2026-12-17',
        resourceId: 'r',
        start: '20:00',
        end: '21:00',
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual(OK);
    expect(calls).toEqual([
      {
        name: 'createSlot',
        fields: { date: '2026-12-17', resourceId: 'r', start: '20:00', end: '21:00' },
      },
    ]);
  });

  it('DELETE /api/admin/slots/:slotId: o id do caminho manda (o do corpo é ignorado)', async () => {
    await remove(
      req('DELETE', `/api/admin/slots/${SLOT}`, { date: '2026-12-17', slotId: 'outro' }),
      params({ slotId: SLOT }),
    );
    expect(calls[0]).toEqual({
      name: 'removeSlot',
      fields: { date: '2026-12-17', slotId: SLOT },
    });
  });

  it('PATCH /api/admin/reservations/:id/(confirm|check-in|complete)', async () => {
    for (const [name, step] of [
      ['confirmRequest', 'confirm'],
      ['checkIn', 'check-in'],
      ['complete', 'complete'],
    ] as const) {
      await transition(
        req('PATCH', `/api/admin/reservations/${RESV}/${step}`, {
          date: '2026-12-17',
          slotId: SLOT,
        }),
        params({ reservationId: RESV, transition: step }),
      );
      expect(calls.at(-1)).toEqual({
        name,
        fields: { date: '2026-12-17', slotId: SLOT, reservationId: RESV },
      });
    }
  });

  it('transição desconhecida: 404 em JSON, sem chamar nada', async () => {
    const res = await transition(
      req('PATCH', `/api/admin/reservations/${RESV}/cancel`, {}),
      params({ reservationId: RESV, transition: 'cancel' }),
    );
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ ok: false });
    expect(calls).toEqual([]);
  });

  it('outra origem: 403 em JSON com banner, sem chamar a mutação (CSRF)', async () => {
    const res = await create(
      req(
        'POST',
        '/api/admin/slots',
        { date: '2026-12-17' },
        {
          'sec-fetch-site': 'cross-site',
          host: 'web.test',
        },
      ),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      ok: false,
      banner: { tone: 'error', title: 'Pedido recusado: ele não veio desta página.' },
    });
    expect(calls).toEqual([]);
  });

  it('corpo que não é formulário: 400 em JSON, sem chamar a mutação', async () => {
    const res = await create(
      new Request('http://web.test/api/admin/slots', {
        method: 'POST',
        body: '{"a":1}',
        headers: { ...SAME, 'content-type': 'application/json' },
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false });
    expect(calls).toEqual([]);
  });
});
