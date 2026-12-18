import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionResult } from '@/lib/reservations/detail';
import { cancelDialogCopy } from '@/lib/reservations/detail';
import { RESERVATION } from '@/lib/reservations/detail.fixtures';

const confirmAction = vi.fn<(id: string) => Promise<ActionResult>>();
const checkInAction = vi.fn<(id: string) => Promise<ActionResult>>();
const completeAction = vi.fn<(id: string) => Promise<ActionResult>>();
const cancelAction =
  vi.fn<(id: string, prev: ActionResult, data: FormData) => Promise<ActionResult>>();
vi.mock('./actions', () => ({
  confirmAction: (id: string) => confirmAction(id),
  checkInAction: (id: string) => checkInAction(id),
  completeAction: (id: string) => completeAction(id),
  cancelAction: (id: string, prev: ActionResult, data: FormData) => cancelAction(id, prev, data),
}));

import {
  ActionBar,
  ActionFeedback,
  BlockedNotes,
  DetailActionsProvider,
  type ActionTarget,
} from './detail-actions';

// Slot da fixture: 14:30 de 17 dez em São Paulo (17:30Z).
const FAR = '2026-12-17T12:00:00.000Z'; // 5 h 30 min antes
const UNDER_4H = '2026-12-17T14:50:00.000Z'; // 2 h 40 min antes
const CHECK_IN_OPEN = '2026-12-17T16:00:00.000Z'; // 1 h 30 min antes

function target(over: Partial<ActionTarget> = {}): ActionTarget {
  return {
    id: RESERVATION.id,
    code: RESERVATION.code,
    role: 'AGENT',
    status: 'PENDING',
    isExpired: false,
    slot: RESERVATION.slot,
    dialog: cancelDialogCopy(RESERVATION),
    ...over,
  };
}

function renderAt(now: string, over: Partial<ActionTarget> = {}, children?: ReactNode) {
  vi.setSystemTime(new Date(now));
  return render(
    <DetailActionsProvider target={target(over)} serverNow={now}>
      <ActionFeedback />
      {children ?? <ActionBar variant="desktop" />}
    </DetailActionsProvider>,
  );
}

const button = (name: string) => screen.queryByRole('button', { name });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  for (const fn of [confirmAction, checkInAction, completeAction, cancelAction]) fn.mockReset();
});
afterEach(() => vi.useRealTimers());

describe('ActionBar segue reservationActions', () => {
  it('PENDING longe do início: confirmar e cancelar ativos', () => {
    renderAt(FAR);
    expect(button('Confirmar reserva')).toBeEnabled();
    expect(button('Cancelar reserva')).toBeEnabled();
    expect(button('Fazer check-in')).toBeNull();
    expect(button('Concluir atendimento')).toBeNull();
  });

  it('PENDING já expirada (isExpired): sem confirmar', () => {
    renderAt(FAR, { isExpired: true });
    expect(button('Confirmar reserva')).toBeNull();
  });

  it('a menos de 4 h: cancelar bloqueado com o tempo restante, sem botão ativo', () => {
    renderAt(UNDER_4H);
    expect(button('Cancelar reserva')).toBeDisabled();
    expect(
      screen.getByText('Faltam 2 h 40 min para o início. Cancelamentos fecham 4 h antes.'),
    ).toBeInTheDocument();
  });

  it('CONFIRMED na janela do check-in: "Fazer check-in" ativo', () => {
    renderAt(CHECK_IN_OPEN, { status: 'CONFIRMED' });
    expect(button('Fazer check-in')).toBeEnabled();
    expect(button('Confirmar reserva')).toBeNull();
  });

  it('CONFIRMED antes da janela: check-in desabilitado com o motivo', () => {
    renderAt(FAR, { status: 'CONFIRMED' });
    expect(button('Fazer check-in')).toBeDisabled();
    expect(screen.getByText('O check-in abre 2 h antes do início.')).toBeInTheDocument();
  });

  it('CHECKED_IN: "Concluir atendimento"', () => {
    renderAt('2026-12-17T17:40:00.000Z', { status: 'CHECKED_IN' });
    expect(button('Concluir atendimento')).toBeEnabled();
    expect(button('Cancelar reserva')).toBeNull();
  });

  it('celular: "Cancelar" no rodapé e os avisos fora dele (BlockedNotes)', () => {
    renderAt(
      UNDER_4H,
      {},
      <>
        <BlockedNotes variant="mobile" />
        <ActionBar variant="mobile" />
      </>,
    );
    expect(button('Cancelar')).toBeDisabled();
    expect(button('Confirmar reserva')).toBeEnabled();
    expect(
      screen.getByText('Faltam 2 h 40 min para o início. Cancelamentos fecham 4 h antes.'),
    ).toBeInTheDocument();
  });
});

describe('resultado das ações', () => {
  it('confirmar com rejectedCount > 0: aviso azul', async () => {
    const user = userEvent.setup();
    confirmAction.mockResolvedValue({
      ok: true,
      banner: {
        tone: 'info',
        title: 'Reserva APX-9F1A confirmada. 2 pedidos recusados por conflito de horário.',
      },
    });
    renderAt(FAR);
    await user.click(button('Confirmar reserva')!);
    expect(confirmAction).toHaveBeenCalledWith(RESERVATION.id);
    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent(
      'Reserva APX-9F1A confirmada. 2 pedidos recusados por conflito de horário.',
    );
  });

  it('409 SLOT_ALREADY_BOOKED: banner de erro no topo com a mensagem da API', async () => {
    const user = userEvent.setup();
    confirmAction.mockResolvedValue({
      ok: false,
      banner: {
        tone: 'error',
        title: 'Este horário já tem uma reserva confirmada.',
        detail: 'A reserva abaixo já mostra a situação atual.',
      },
    });
    renderAt(FAR);
    await user.click(button('Confirmar reserva')!);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Este horário já tem uma reserva confirmada.');
    expect(alert).toHaveTextContent('A reserva abaixo já mostra a situação atual.');
  });

  it('durante o envio: o botão fica ocupado e os outros desabilitados', async () => {
    const user = userEvent.setup();
    let resolve!: (r: ActionResult) => void;
    confirmAction.mockReturnValue(new Promise((r) => (resolve = r)));
    renderAt(FAR);
    await user.click(button('Confirmar reserva')!);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Confirmar reserva/ })).toHaveAttribute(
        'aria-busy',
        'true',
      ),
    );
    expect(button('Cancelar reserva')).toBeDisabled();
    resolve({ ok: true });
    await waitFor(() => expect(button('Cancelar reserva')).toBeEnabled());
  });

  it('check-in e conclusão chamam as próprias actions', async () => {
    const user = userEvent.setup();
    checkInAction.mockResolvedValue({ ok: true });
    renderAt(CHECK_IN_OPEN, { status: 'CONFIRMED' });
    await user.click(button('Fazer check-in')!);
    expect(checkInAction).toHaveBeenCalledWith(RESERVATION.id);
  });
});

describe('diálogo de cancelamento', () => {
  it('motivo opcional, conta até 300 e confirma com "Cancelar reserva"', async () => {
    const user = userEvent.setup();
    cancelAction.mockResolvedValue({ ok: true });
    renderAt(FAR);
    await user.click(button('Cancelar reserva')!);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Cancelar a reserva APX-9F1A?');
    expect(dialog).toHaveTextContent('Cancelar esta reserva?');
    const reason = within(dialog).getByRole('textbox', { name: /Motivo/ });
    expect(reason).toHaveAttribute('maxLength', '300');
    expect(reason).not.toBeRequired();
    await user.type(reason, 'Voo remarcado.');
    expect(within(dialog).getByText('14/300')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar reserva' }));
    expect(cancelAction).toHaveBeenCalledTimes(1);
    const [id, , data] = cancelAction.mock.calls[0]!;
    expect(id).toBe(RESERVATION.id);
    expect(data.get('reason')).toBe('Voo remarcado.');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('"Manter reserva" fecha sem chamar a API', async () => {
    const user = userEvent.setup();
    renderAt(FAR);
    await user.click(button('Cancelar reserva')!);
    await user.click(screen.getByRole('button', { name: 'Manter reserva' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(cancelAction).not.toHaveBeenCalled();
  });

  it('erro de campo fica no diálogo', async () => {
    const user = userEvent.setup();
    cancelAction.mockResolvedValue({
      ok: false,
      fieldError: 'O motivo pode ter no máximo 300 caracteres.',
    });
    renderAt(FAR);
    await user.click(button('Cancelar reserva')!);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar reserva' }));
    expect(
      await within(dialog).findByText('O motivo pode ter no máximo 300 caracteres.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: /Motivo/ })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('erro da API (ex.: janela fechou): fecha o diálogo e mostra o banner no topo', async () => {
    const user = userEvent.setup();
    cancelAction.mockResolvedValue({
      ok: false,
      banner: { tone: 'error', title: 'Cancelamentos fecham 4 h antes do início.' },
    });
    renderAt(FAR);
    await user.click(button('Cancelar reserva')!);
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar reserva' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cancelamentos fecham 4 h antes do início.',
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
