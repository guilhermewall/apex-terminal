import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pendingPanel, selectionKey, slotContext } from '@/lib/admin/panel';
import type { AdminActionResult } from '@/lib/admin/mutations';
import { type RouteSpy, stubRouteFetch } from '../../../test/route-fetch';
import { board, S_PENDING } from '@/lib/admin/board.fixtures';

const confirmRequestAction = vi.fn<RouteSpy>();
const replace = vi.fn();
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ replace, refresh: vi.fn() }),
}));

import { ConfirmRequestButton } from './confirm-request-button';
import { AdminFeedbackProvider, PanelFeedback } from './panel-feedback';

const RESV_A = 'c0000000-0000-4000-8000-00000000000a';
const RESV_B = 'c0000000-0000-4000-8000-00000000000b';
const ctx = slotContext(board, S_PENDING, new Date('2026-12-17T17:52:00Z'))!;
const model = pendingPanel(ctx, { items: [], total: 2 });
const requests = [
  {
    id: RESV_A,
    name: 'Otávio Mendes',
    pax: '4 pessoas',
    code: 'APX-5K1M',
    requestedAt: '',
    expired: false,
  },
  {
    id: RESV_B,
    name: 'Camila Duarte',
    pax: '10 pessoas',
    code: 'APX-7T3P',
    requestedAt: '',
    expired: false,
  },
];
const KEY = selectionKey({ kind: 'slot', slotId: S_PENDING });

function renderList() {
  return render(
    <AdminFeedbackProvider selectionKey={KEY}>
      <PanelFeedback selectionKey={KEY} variant="aside" />
      <ul>
        {requests.map((q) => (
          <li key={q.id}>
            <ConfirmRequestButton model={model} request={q} variant="aside" />
          </li>
        ))}
      </ul>
    </AdminFeedbackProvider>,
  );
}

beforeEach(() => {
  stubRouteFetch({
    [`PATCH /api/admin/reservations/${RESV_A}/confirm`]: confirmRequestAction,
    [`PATCH /api/admin/reservations/${RESV_B}/confirm`]: confirmRequestAction,
  });
  confirmRequestAction.mockReset();
});

describe('ConfirmRequestButton (AdminSlots.dc.html:179; Mobile :135)', () => {
  it('"Confirmar" com o nome acessível do pedido; manda reserva, slot e dia', async () => {
    const href = `/admin/slots?date=2026-12-17&slot=${S_PENDING}&note=confirmed&rejected=1`;
    confirmRequestAction.mockResolvedValue({ ok: true, href });
    renderList();
    const button = screen.getByRole('button', {
      name: 'Confirmar pedido de Otávio Mendes, APX-5K1M',
    });
    expect(button).toHaveTextContent('Confirmar');
    await userEvent.setup().click(button);
    await waitFor(() => expect(confirmRequestAction).toHaveBeenCalledOnce());
    expect(Object.fromEntries(confirmRequestAction.mock.calls[0]![0].entries())).toEqual({
      date: '2026-12-17',
      slotId: S_PENDING,
      reservationId: RESV_A,
    });
    // O painel vira a reserva com o aviso: navegação no cliente, não redirect (R13).
    await waitFor(() => expect(replace).toHaveBeenCalledWith(href, { scroll: false }));
  });

  it('pedido já resolvido por outra pessoa (409): banner do mapeamento no painel', async () => {
    confirmRequestAction.mockResolvedValue({
      ok: false,
      refresh: true,
      code: 'SLOT_ALREADY_BOOKED',
      banner: {
        tone: 'error',
        title: 'Outra reserva já ocupa este horário.',
        detail: 'O mapa já mostra a situação atual.',
      },
    });
    renderList();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Confirmar pedido de Camila Duarte, APX-7T3P' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Outra reserva já ocupa este horário. O mapa já mostra a situação atual.',
    );
  });

  it('enquanto um pedido confirma, nenhum outro Confirmar dispara', async () => {
    let finish: (value: AdminActionResult) => void = () => {};
    confirmRequestAction.mockImplementation(
      () => new Promise<AdminActionResult>((resolve) => (finish = resolve)),
    );
    renderList();
    const user = userEvent.setup();
    const [first, second] = within(document.body).getAllByRole('button');
    await user.click(first!);
    await waitFor(() => expect(first).toBeDisabled());
    expect(second).toBeDisabled();
    await user.click(first!);
    await user.click(second!);
    expect(confirmRequestAction).toHaveBeenCalledOnce();
    await act(async () => finish({ ok: true }));
    await waitFor(() => expect(second).toBeEnabled());
  });
});
