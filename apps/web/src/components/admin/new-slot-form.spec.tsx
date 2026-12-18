import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SlotBoardResponse } from '@apex/contracts';
import { newPanel, selectionKey } from '@/lib/admin/panel';
import type { AdminActionResult } from '@/lib/admin/mutations';
import { AURORA, at, board, DAY, H3, slot } from '@/lib/admin/board.fixtures';

const createSlotAction =
  vi.fn<(prev: AdminActionResult, data: FormData) => Promise<AdminActionResult>>();
vi.mock('@/app/(app)/admin/slots/actions', () => ({
  createSlotAction: (prev: AdminActionResult, data: FormData) => createSlotAction(prev, data),
}));
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  unstable_rethrow: () => {},
}));

const keepPanelFocus = vi.fn();
vi.mock('./panel/panel-focus', async (original) => ({
  ...(await original<typeof import('./panel/panel-focus')>()),
  keepPanelFocus: (key: string) => keepPanelFocus(key),
}));

import { NewSlotForm } from './new-slot-form';
import { AdminFeedbackProvider } from './panel-feedback';

// 17/12/2026 14:52 em São Paulo
const NOW = new Date(at('14:52'));
const model = (b: SlotBoardResponse = board, start = '16:00', end = '17:00') =>
  newPanel(b, { kind: 'new', resourceId: H3, start, end }, { now: NOW });

function renderForm(variant: 'aside' | 'sheet' = 'aside', m = model()) {
  const key = selectionKey({ kind: 'new', resourceId: m.resourceId, start: m.start, end: m.end });
  return render(
    <AdminFeedbackProvider selectionKey={key}>
      <NewSlotForm model={m} variant={variant} />
    </AdminFeedbackProvider>,
  );
}

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const submit = () => screen.getByRole('button', { name: 'Criar slot' });
let replaceState: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  createSlotAction.mockReset();
  replace.mockReset();
  replaceState = vi.spyOn(window.history, 'replaceState');
});
afterEach(() => replaceState.mockRestore());

describe('NewSlotForm (AdminSlots.dc.html:127-143; MobileAdminSlots.dc.html:80-97)', () => {
  it('campos pré-preenchidos com ids por variante; horário livre em verde; botão ativo', () => {
    renderForm();
    const resource = screen.getByLabelText('Recurso') as HTMLSelectElement;
    expect(resource.id).toBe('aside-ns-r');
    expect(resource.value).toBe(H3);
    expect([...resource.options].map((o) => o.text)).toEqual(['Sala VIP Aurora', 'Hangar 3']);
    expect(field('Data')).toHaveValue(DAY);
    expect(field('Início')).toHaveValue('16:00');
    expect(field('Início')).toHaveAttribute('step', '900');
    expect(field('Fim')).toHaveValue('17:00');
    expect(screen.getByText('Horário livre neste recurso: 16:00 às 17:00.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(submit()).toBeEnabled();
  });

  it('fim antes do início: erro imediato, campos inválidos, botão desabilitado', () => {
    renderForm();
    fireEvent.change(field('Fim'), { target: { value: '15:00' } });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('O fim precisa ser depois do início.');
    expect(alert.id).toBe('aside-ns-err');
    expect(field('Início')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Fim')).toHaveAttribute('aria-describedby', 'aside-ns-err');
    expect(field('Fim').className).toContain('border-error-border');
    expect(submit()).toBeDisabled();
    expect(screen.queryByText(/Horário livre neste recurso/)).toBeNull();
  });

  it('sobreposição com um slot do mesmo recurso: a frase literal com o artigo do recurso', () => {
    renderForm();
    fireEvent.change(field('Início'), { target: { value: '15:00' } });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'O Hangar 3 já tem um slot das 14:00 às 16:00 que sobrepõe este horário.',
    );
    expect(submit()).toBeDisabled();
  });

  it('editar o horário reescreve a URL sem recarregar (o mapa redesenha a proposta)', () => {
    renderForm();
    fireEvent.change(field('Início'), { target: { value: '18:00' } });
    fireEvent.change(field('Fim'), { target: { value: '19:30' } });
    expect(replaceState).toHaveBeenLastCalledWith(
      null,
      '',
      `/admin/slots?date=${DAY}&resource=${H3}&start=18:00&end=19:30`,
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it('trocar o recurso relê a página (lista e mapa do recurso novo), com o mesmo horário', () => {
    renderForm();
    fireEvent.change(screen.getByLabelText('Recurso'), { target: { value: AURORA } });
    // O foco volta ao select quando a página do recurso novo chegar (não ao título).
    expect(keepPanelFocus).toHaveBeenCalledWith(`new:${AURORA}:16:00-17:00`);
    expect(replace).toHaveBeenCalledWith(
      `/admin/slots?date=${DAY}&resource=${AURORA}&start=16:00&end=17:00`,
      { scroll: false },
    );
  });

  it('trocar a data abre o mesmo novo slot no outro dia', () => {
    renderForm();
    fireEvent.change(field('Data'), { target: { value: '2026-12-18' } });
    expect(replace).toHaveBeenCalledWith(
      `/admin/slots?date=2026-12-18&resource=${H3}&start=16:00&end=17:00`,
      { scroll: false },
    );
  });

  it('"Criar slot" manda dia, recurso e horários; pendente desabilita (um envio só)', async () => {
    let finish: (value: AdminActionResult) => void = () => {};
    createSlotAction.mockImplementation(
      () => new Promise<AdminActionResult>((resolve) => (finish = resolve)),
    );
    renderForm();
    const user = userEvent.setup();
    await user.click(submit());
    await waitFor(() => expect(submit()).toBeDisabled());
    await user.click(submit());
    expect(createSlotAction).toHaveBeenCalledOnce();
    expect(Object.fromEntries(createSlotAction.mock.calls[0]![1].entries())).toEqual({
      date: DAY,
      resourceId: H3,
      start: '16:00',
      end: '17:00',
    });
    await act(async () => finish({ ok: true }));
  });

  it('409 da API e o mapa relido com o slot novo: a mesma frase da validação, uma vez', async () => {
    createSlotAction.mockResolvedValue({
      ok: false,
      refresh: true,
      code: 'SLOT_OVERLAP',
      banner: {
        tone: 'error',
        title: 'O recurso já tem um slot que se sobrepõe a esta janela.',
        detail: 'O mapa já mostra a situação atual.',
      },
    });
    const view = renderForm();
    await userEvent.setup().click(submit());
    await screen.findByRole('alert');
    // A página relida traz o slot que outra pessoa criou das 16:30 às 17:30.
    const reread: SlotBoardResponse = {
      ...board,
      resources: [
        board.resources[0]!,
        {
          ...board.resources[1]!,
          slots: [...board.resources[1]!.slots, slot('d1', '16:30', '17:30', 'FREE')],
        },
      ],
    };
    view.rerender(
      <AdminFeedbackProvider
        selectionKey={selectionKey({ kind: 'new', resourceId: H3, start: '16:00', end: '17:00' })}
      >
        <NewSlotForm model={model(reread)} variant="aside" key="reread" />
      </AdminFeedbackProvider>,
    );
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'O Hangar 3 já tem um slot das 16:30 às 17:30 que sobrepõe este horário.',
    );
  });

  it('409 sem o conflito no board do dia: a mensagem da API no mesmo lugar', async () => {
    createSlotAction.mockResolvedValue({
      ok: false,
      refresh: true,
      code: 'SLOT_OVERLAP',
      banner: {
        tone: 'error',
        title: 'O recurso já tem um slot que se sobrepõe a esta janela.',
        detail: 'O mapa já mostra a situação atual.',
      },
    });
    renderForm();
    await userEvent.setup().click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'O recurso já tem um slot que se sobrepõe a esta janela. O mapa já mostra a situação atual.',
    );
    // Erro do servidor não trava o botão: dá para tentar de novo.
    expect(submit()).toBeEnabled();
    // Editar o horário tira o erro antigo.
    fireEvent.change(field('Fim'), { target: { value: '18:00' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('o <form> tem o nome do título do painel (AdminSlots.dc.html:128)', () => {
    const { container } = renderForm();
    expect(container.querySelector('form')).toHaveAttribute('aria-labelledby', 'panel-heading');
    renderForm('sheet');
    expect(document.querySelectorAll('form')[1]).toHaveAttribute(
      'aria-labelledby',
      'sheet-heading',
    );
  });

  it('sucesso: abre o slot criado com replace, sem rolar', async () => {
    createSlotAction.mockResolvedValue({ ok: true, href: `/admin/slots?date=${DAY}&slot=novo` });
    renderForm();
    await userEvent.setup().click(submit());
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith(`/admin/slots?date=${DAY}&slot=novo`, {
        scroll: false,
      }),
    );
  });

  it('sem seleção (janela sugerida) e 409: vai para a janela enviada, e o banner fica nela', async () => {
    const window = `/admin/slots?date=${DAY}&resource=${H3}&start=16:00&end=17:00`;
    const key = selectionKey({ kind: 'new', resourceId: H3, start: '16:00', end: '17:00' });
    createSlotAction.mockResolvedValue({
      ok: false,
      refresh: true,
      code: 'SLOT_OVERLAP',
      banner: {
        tone: 'error',
        title: 'Conflito na API.',
        detail: 'O mapa já mostra a situação atual.',
      },
      href: window,
      feedbackKey: key,
    });
    const view = render(
      <AdminFeedbackProvider selectionKey="none">
        <NewSlotForm model={model()} variant="aside" />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(submit());
    await waitFor(() => expect(replace).toHaveBeenCalledWith(window, { scroll: false }));
    view.rerender(
      <AdminFeedbackProvider selectionKey={key}>
        <NewSlotForm model={model()} variant="aside" key="landed" />
      </AdminFeedbackProvider>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Conflito na API.');
  });

  it('no celular: ids da folha, erro sem ícone, botão de 54px', () => {
    renderForm('sheet');
    expect(screen.getByLabelText('Recurso').id).toBe('sheet-ns-r');
    fireEvent.change(field('Fim'), { target: { value: '15:00' } });
    const alert = screen.getByRole('alert');
    expect(alert.tagName).toBe('P');
    expect(alert.id).toBe('sheet-ns-err');
    expect(alert.querySelector('svg')).toBeNull();
    expect(submit().className).toContain('h-[54px]');
  });

  it('no desktop o erro tem o ícone do protótipo (:138)', () => {
    renderForm();
    fireEvent.change(field('Fim'), { target: { value: '15:00' } });
    expect(screen.getByRole('alert').querySelector('svg')).not.toBeNull();
  });

  it('horário no passado: aviso e botão desabilitado', () => {
    renderForm('aside', model(board, '07:00', '08:00'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Este horário já passou. Escolha um início depois de agora.',
    );
    expect(submit()).toBeDisabled();
  });
});
