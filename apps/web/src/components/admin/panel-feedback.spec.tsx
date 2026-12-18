import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminActionResult } from '@/lib/admin/mutations';

/*
 * `usePanelMutation` (Ruling R14): o formulário do painel faz `fetch` na rota do BFF, com o estado
 * de pendente em React comum, e depois navega (`router.replace`, como o clique no mapa), relê
 * (`router.refresh`) ou só mostra o banner.
 */
const replace = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, refresh }) }));

import { AdminFeedbackProvider, PanelFeedback, usePanelMutation } from './panel-feedback';
import { PanelFocus, takeSheetMutation } from './panel/panel-focus';

const ENDPOINT = { url: '/api/admin/slots/s-a', method: 'DELETE' } as const;
const ORIGIN = '/admin/slots?date=2026-12-17&slot=a';

const fetchMock = vi.fn<typeof fetch>();
const respond = (body: AdminActionResult, status = 200) =>
  fetchMock.mockResolvedValueOnce(Response.json(body, { status }));

function Button({ selection = 'slot:a' }: { selection?: string }) {
  const { onSubmit, disabled } = usePanelMutation(selection, ENDPOINT);
  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="date" value="2026-12-17" />
      <button type="submit" disabled={disabled}>
        Agir
      </button>
    </form>
  );
}

const agir = () => screen.getByRole('button', { name: 'Agir' });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  replace.mockReset();
  refresh.mockReset();
  window.history.replaceState(null, '', ORIGIN);
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('usePanelMutation (rota do BFF, sem Server Action)', () => {
  it('manda o formulário com o método da rota; sucesso com href: replace sem rolar', async () => {
    respond({ ok: true, href: '/admin/slots?date=2026-12-17&slot=b' });
    render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <Button />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/admin/slots?date=2026-12-17&slot=b', {
        scroll: false,
      }),
    );
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/admin/slots/s-a');
    expect(init?.method).toBe('DELETE');
    expect(Object.fromEntries((init?.body as FormData).entries())).toEqual({ date: '2026-12-17' });
    expect(refresh).not.toHaveBeenCalled();
    // Depois do sucesso o botão não volta: a página que chega remonta o painel.
    expect(agir()).toBeDisabled();
  });

  it('pendente: o segundo clique não manda outro pedido', async () => {
    let finish: (res: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((r) => (finish = r)));
    render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <Button />
      </AdminFeedbackProvider>,
    );
    const user = userEvent.setup();
    await user.click(agir());
    await waitFor(() => expect(agir()).toBeDisabled());
    await user.click(agir());
    expect(fetchMock).toHaveBeenCalledOnce();
    await act(async () => finish(Response.json({ ok: true })));
  });

  it('sucesso sem href (check-in, concluir): relê a página', async () => {
    respond({ ok: true });
    render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <Button />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(replace).not.toHaveBeenCalled();
  });

  it('href igual ao endereço atual: não navega, relê', async () => {
    respond({ ok: true, href: '/admin/slots?slot=a&date=2026-12-17' });
    render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <Button />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(replace).not.toHaveBeenCalled();
  });

  it('recusa que mudou o que se via (409, refresh): banner, relê e o botão volta', async () => {
    respond({
      ok: false,
      refresh: true,
      code: 'SLOT_HAS_RESERVATIONS',
      banner: { tone: 'error', title: 'Este slot tem reservas ativas e não pode ser removido.' },
    });
    render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <PanelFeedback selectionKey="slot:a" variant="aside" />
        <Button />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Este slot tem reservas ativas e não pode ser removido.',
    );
    expect(refresh).toHaveBeenCalledOnce();
    expect(replace).not.toHaveBeenCalled();
    expect(agir()).toBeEnabled();
  });

  it('recusa sem releitura (403): só o banner, sem reler nem navegar', async () => {
    respond({ ok: false, refresh: false, banner: { tone: 'error', title: 'Sem permissão.' } });
    render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <PanelFeedback selectionKey="slot:a" variant="aside" />
        <Button />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    expect(await screen.findByRole('alert')).toHaveTextContent('Sem permissão.');
    expect(refresh).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    expect(agir()).toBeEnabled();
  });

  it('falha com href e feedbackKey (404 ao remover): navega, e o banner fica com a seleção de destino', async () => {
    const target = 'new:r:14:00-16:00';
    respond({
      ok: false,
      refresh: true,
      banner: { tone: 'error', title: 'Slot não encontrado.' },
      href: '/admin/slots?date=2026-12-17&resource=r&start=14:00&end=16:00',
      feedbackKey: target,
    });
    const view = render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <Button />
        <PanelFeedback selectionKey={target} variant="aside" />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    await waitFor(() => expect(replace).toHaveBeenCalledOnce());
    view.rerender(
      <AdminFeedbackProvider selectionKey={target}>
        <Button selection={target} />
        <PanelFeedback selectionKey={target} variant="aside" />
      </AdminFeedbackProvider>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Slot não encontrado.');
  });

  it('sucesso que navega: os outros botões ficam travados até a página de destino chegar', async () => {
    const target = '/admin/slots?date=2026-12-17&slot=a&note=confirmed&rejected=1';
    respond({ ok: true, href: target });
    function Other() {
      const { disabled } = usePanelMutation('slot:a', ENDPOINT);
      return (
        <button type="button" disabled={disabled}>
          Outro
        </button>
      );
    }
    const tree = (stateHref: string) => (
      <AdminFeedbackProvider selectionKey="slot:a" stateHref={stateHref}>
        <Button />
        <Other />
      </AdminFeedbackProvider>
    );
    const view = render(tree(ORIGIN));
    await userEvent.setup().click(agir());
    await waitFor(() => expect(replace).toHaveBeenCalledOnce());
    // A mesma seleção (confirmar fica no slot): só o endereço novo destrava.
    expect(screen.getByRole('button', { name: 'Outro' })).toBeDisabled();
    view.rerender(tree(target));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Outro' })).toBeEnabled());
  });

  it('sucesso que navega e a página nunca chega: solta a trava em 15 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      respond({ ok: true, href: '/admin/slots?date=2026-12-17&slot=b' });
      render(
        <AdminFeedbackProvider selectionKey="slot:a" stateHref={ORIGIN}>
          <Button />
        </AdminFeedbackProvider>,
      );
      await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(agir());
      await waitFor(() => expect(replace).toHaveBeenCalledOnce());
      expect(agir()).toBeDisabled();
      await act(async () => {
        vi.advanceTimersByTime(14_000);
      });
      expect(agir()).toBeDisabled();
      await act(async () => {
        vi.advanceTimersByTime(1_500);
      });
      expect(agir()).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a página de destino chega antes de 15 s: o timer é cancelado', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      respond({ ok: true, href: '/admin/slots?date=2026-12-17&slot=b' });
      const tree = (href: string) => (
        <AdminFeedbackProvider selectionKey="slot:a" stateHref={href}>
          <Button />
        </AdminFeedbackProvider>
      );
      const view = render(tree(ORIGIN));
      await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(agir());
      await waitFor(() => expect(replace).toHaveBeenCalledOnce());
      view.rerender(tree('/admin/slots?date=2026-12-17&slot=b'));
      await waitFor(() => expect(agir()).toBeEnabled());
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('o usuário foi para outro slot enquanto o pedido estava no ar: não navega nem relê', async () => {
    let finish: (res: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((r) => (finish = r)));
    render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <Button />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    window.history.replaceState(null, '', '/admin/slots?date=2026-12-17&slot=outro');
    await act(async () =>
      finish(Response.json({ ok: true, href: '/admin/slots?date=2026-12-17&slot=b' })),
    );
    expect(replace).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(takeSheetMutation('/admin/slots?date=2026-12-17&slot=b')).toBe(false);
  });

  it('sessão acabou (login no JSON): vai para o login, sem banner', async () => {
    const login = `/login?reason=expired&next=${encodeURIComponent(ORIGIN)}`;
    respond({
      ok: false,
      code: 'UNAUTHENTICATED',
      banner: { tone: 'error', title: 'Sua sessão expirou. Entre novamente para continuar.' },
      login,
    });
    render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <PanelFeedback selectionKey="slot:a" variant="aside" />
        <Button />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    await waitFor(() => expect(replace).toHaveBeenCalledWith(login));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['rede fora', () => fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'))],
    [
      'resposta que não é JSON (502)',
      () => fetchMock.mockResolvedValueOnce(new Response('<html>502</html>', { status: 502 })),
    ],
    [
      '500 que não é JSON',
      () =>
        fetchMock.mockResolvedValueOnce(
          new Response('Internal Server Error', {
            status: 500,
            headers: { 'content-type': 'text/plain' },
          }),
        ),
    ],
  ])('%s: o banner de rede e o botão volta', async (_name, arrange) => {
    arrange();
    render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <PanelFeedback selectionKey="slot:a" variant="aside" />
        <Button />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível falar com o servidor. Tente de novo em alguns segundos.',
    );
    expect(agir()).toBeEnabled();
  });

  it('a falha sem releitura descarta a mutação (a folha não a toma por resultado depois)', async () => {
    respond({ ok: false, refresh: false, banner: { tone: 'error', title: 'Sem permissão.' } });
    render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <Button />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    await waitFor(() => expect(agir()).toBeEnabled());
    expect(takeSheetMutation(ORIGIN)).toBe(false);
  });

  it('remover no desktop: o foco vai para a nota verde da página que chegou, não para o título', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({ matches: query.includes('min-width') })),
    );
    const target = '/admin/slots?date=2026-12-17&resource=r&start=20:00&end=21:00&note=removed';
    respond({ ok: true, href: target });
    /** A região com chave: o painel do slot antes; o novo slot com a nota depois de chegar. */
    const region = (href: string | null) => (
      <div key={href ?? 'inicial'}>
        {/* O botão está na região: desmonta com a resposta, e o foco cai no body. */}
        {!href && <Button />}
        {href && (
          <p id="aside-panel-notice" role="status" tabIndex={-1}>
            Slot das 20:00 às 21:00 removido do Hangar 3.
          </p>
        )}
        <h2 id="panel-heading" tabIndex={-1}>
          {href ? 'Novo slot' : 'Hangar 3'}
        </h2>
        <PanelFocus
          selectionKey={href ? 'new:r:20:00-21:00' : 'slot:a'}
          stateHref={href ?? ORIGIN}
          targetId="panel-heading"
          feedbackIds={['aside-panel-feedback', 'aside-panel-notice']}
        />
      </div>
    );
    const view = render(
      <AdminFeedbackProvider selectionKey="slot:a">{region(null)}</AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    await waitFor(() => expect(replace).toHaveBeenCalledOnce());
    view.rerender(
      <AdminFeedbackProvider selectionKey="new:r:20:00-21:00">
        {region(target)}
      </AdminFeedbackProvider>,
    );
    expect(screen.getByRole('status')).toHaveFocus();
  });
});
