import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReservationPanelModel } from '@/lib/admin/panel';
import type { AdminActionResult } from '@/lib/admin/mutations';
import { S_CHECKIN } from '@/lib/admin/board.fixtures';

type Action = (prev: AdminActionResult, data: FormData) => Promise<AdminActionResult>;
const checkInAction = vi.fn<Action>();
const completeAction = vi.fn<Action>();
const replace = vi.fn();
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ replace }),
}));
vi.mock('@/app/(app)/admin/slots/actions', () => ({
  checkInAction: (prev: AdminActionResult, data: FormData) => checkInAction(prev, data),
  completeAction: (prev: AdminActionResult, data: FormData) => completeAction(prev, data),
}));

import { AdminFeedbackProvider, PanelFeedback } from './panel-feedback';
import { QuickAction } from './quick-action';

const RESV = 'c0000000-0000-4000-8000-000000000014';
const model = (
  quickAction: 'check-in' | 'complete',
): ReservationPanelModel & { quickAction: 'check-in' | 'complete' } => ({
  kind: 'reservation',
  slotId: S_CHECKIN,
  date: '2026-12-17',
  header: {
    label: 'Confirmada',
    tone: 'confirmed',
    resourceName: 'Hangar 3',
    start: '11:00',
    end: '13:00',
    newSlotHref: '/admin/slots',
  },
  reservation: {
    id: RESV,
    code: 'APX-3M8D',
    passengerName: 'Ricardo Tavares',
    pax: 'Aeronave PS-RTV',
    href: `/reservations/${RESV}`,
  },
  quickAction,
});
const KEY = `slot:${S_CHECKIN}`;

function renderAction(kind: 'check-in' | 'complete') {
  return render(
    <AdminFeedbackProvider selectionKey={KEY}>
      <PanelFeedback selectionKey={KEY} variant="aside" />
      <QuickAction model={model(kind)} variant="aside" />
    </AdminFeedbackProvider>,
  );
}

beforeEach(() => {
  checkInAction.mockReset();
  completeAction.mockReset();
});

describe('QuickAction (AdminSlots.dc.html:196-197)', () => {
  it('"Fazer check-in" muda o estado pela action de check-in', async () => {
    checkInAction.mockResolvedValue({ ok: true });
    renderAction('check-in');
    const button = screen.getByRole('button', { name: 'Fazer check-in' });
    expect(button.className).toContain('bg-navy');
    await userEvent.setup().click(button);
    await waitFor(() => expect(checkInAction).toHaveBeenCalledOnce());
    expect(Object.fromEntries(checkInAction.mock.calls[0]![1].entries())).toEqual({
      date: '2026-12-17',
      slotId: S_CHECKIN,
      reservationId: RESV,
    });
    expect(completeAction).not.toHaveBeenCalled();
  });

  it('"Concluir atendimento" pela action de concluir', async () => {
    completeAction.mockResolvedValue({ ok: true });
    renderAction('complete');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Concluir atendimento' }));
    await waitFor(() => expect(completeAction).toHaveBeenCalledOnce());
  });

  it('AGENT forçando: o 403 da API vira o banner do painel', async () => {
    checkInAction.mockResolvedValue({
      ok: false,
      refresh: false,
      code: 'FORBIDDEN_ACTION',
      banner: { tone: 'error', title: 'Seu papel não permite esta ação.' },
    });
    renderAction('check-in');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Fazer check-in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Seu papel não permite esta ação.');
  });
});
