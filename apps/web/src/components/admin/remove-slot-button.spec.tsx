import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { freePanel, selectionKey, slotContext } from '@/lib/admin/panel';
import type { AdminActionResult } from '@/lib/admin/mutations';
import { board, H3, S_H3_FREE } from '@/lib/admin/board.fixtures';

const removeSlotAction =
  vi.fn<(prev: AdminActionResult, data: FormData) => Promise<AdminActionResult>>();
const replace = vi.fn();
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ replace }),
}));
vi.mock('@/app/(app)/admin/slots/actions', () => ({
  removeSlotAction: (prev: AdminActionResult, data: FormData) => removeSlotAction(prev, data),
}));

import { AdminFeedbackProvider, PanelFeedback } from './panel-feedback';
import { RemoveSlotButton } from './remove-slot-button';

const model = freePanel(slotContext(board, S_H3_FREE, new Date('2026-12-17T17:52:00Z'))!);
const KEY = selectionKey({ kind: 'slot', slotId: S_H3_FREE });

function renderButton(variant: 'aside' | 'sheet' = 'aside') {
  return render(
    <AdminFeedbackProvider selectionKey={KEY}>
      <PanelFeedback selectionKey={KEY} variant={variant} />
      <RemoveSlotButton model={model} variant={variant} />
    </AdminFeedbackProvider>,
  );
}

beforeEach(() => {
  removeSlotAction.mockReset();
});

describe('RemoveSlotButton (AdminSlots.dc.html:167; Mobile :123)', () => {
  it('"Remover slot" de perigo, com o slot, o dia, o recurso e o horário escondidos', async () => {
    const href = `/admin/slots?date=2026-12-17&resource=${H3}&start=14:00&end=16:00&note=removed`;
    removeSlotAction.mockResolvedValue({ ok: true, href });
    renderButton();
    const button = screen.getByRole('button', { name: 'Remover slot' });
    expect(button.className).toContain('text-error');
    expect(button.className).toContain('border-error-action-border');
    await userEvent.setup().click(button);
    await waitFor(() => expect(removeSlotAction).toHaveBeenCalledOnce());
    const data = removeSlotAction.mock.calls[0]![1];
    expect(Object.fromEntries(data.entries())).toEqual({
      date: '2026-12-17',
      slotId: S_H3_FREE,
      resourceId: H3,
      start: '14:00',
      end: '16:00',
    });
    await waitFor(() => expect(replace).toHaveBeenCalledWith(href, { scroll: false }));
  });

  it('409 com reservas ativas: o banner literal do protótipo no painel', async () => {
    removeSlotAction.mockResolvedValue({
      ok: false,
      refresh: true,
      code: 'SLOT_HAS_RESERVATIONS',
      banner: { tone: 'error', title: 'Este slot tem reservas ativas e não pode ser removido.' },
    });
    renderButton();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Remover slot' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Este slot tem reservas ativas e não pode ser removido.');
    expect(alert.id).toBe('aside-panel-feedback');
    expect(alert.className).toContain('bg-error-banner-bg');
  });

  it('duplo clique dispara uma vez só: pendente desabilita', async () => {
    let finish: (value: AdminActionResult) => void = () => {};
    removeSlotAction.mockImplementation(
      () => new Promise<AdminActionResult>((resolve) => (finish = resolve)),
    );
    renderButton('sheet');
    const user = userEvent.setup();
    const button = screen.getByRole('button', { name: 'Remover slot' });
    await user.click(button);
    await waitFor(() => expect(button).toBeDisabled());
    await user.click(button);
    expect(removeSlotAction).toHaveBeenCalledOnce();
    await act(async () => finish({ ok: true }));
    await waitFor(() => expect(button).toBeEnabled());
  });
});
