import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, Suspense, use, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminActionResult } from '@/lib/admin/mutations';

/*
 * `usePanelAction` sem redirect nas actions (Ruling R13): o sucesso que troca de painel volta com
 * `href`, e o cliente navega com `router.replace` (o caminho de navegação que o contorno da região
 * com chave cobre). Os botões ficam travados até a navegação terminar.
 */
let navigateTo: (href: string) => void = () => {};
const replace = vi.fn((href: string) => navigateTo(href));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  unstable_rethrow: () => {},
}));

import { AdminFeedbackProvider, PanelFeedback, usePanelAction } from './panel-feedback';

const action = vi.fn<(prev: AdminActionResult, data: FormData) => Promise<AdminActionResult>>();

function Button({ selection }: { selection: string }) {
  const { formAction, disabled } = usePanelAction(selection, action);
  return (
    <form action={formAction}>
      <button type="submit" disabled={disabled}>
        Agir
      </button>
    </form>
  );
}

/** A página que a navegação busca: fica suspensa até `land()`, como o RSC chegando. */
let land: () => void = () => {};
let arrival = Promise.resolve();
function Landing() {
  use(arrival);
  return <p>Página nova</p>;
}

/** Um roteador mínimo: `replace` troca a URL numa transição e a página nova suspende. */
function Router({ children }: { children: (href: string | null) => ReactNode }) {
  const [href, setHref] = useState<string | null>(null);
  navigateTo = setHref;
  return (
    <Suspense fallback={<p>Carregando</p>}>
      {children(href)}
      {href && <Landing key={href} />}
    </Suspense>
  );
}

const agir = () => screen.getByRole('button', { name: 'Agir' });

beforeEach(() => {
  arrival = new Promise<void>((resolve) => (land = resolve));
  navigateTo = () => {};
  action.mockReset();
  replace.mockClear();
  window.history.replaceState(null, '', '/admin/slots?date=2026-12-17&slot=a');
});
afterEach(() => window.history.replaceState(null, '', '/'));

describe('usePanelAction (navegação no cliente, sem redirect)', () => {
  it('sucesso com href: replace sem rolar; travado até a página nova chegar', async () => {
    action.mockResolvedValue({ ok: true, href: '/admin/slots?date=2026-12-17&slot=b' });
    render(
      <Router>
        {() => (
          <AdminFeedbackProvider selectionKey="slot:a">
            <Button selection="slot:a" />
          </AdminFeedbackProvider>
        )}
      </Router>,
    );
    await userEvent.setup().click(agir());
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/admin/slots?date=2026-12-17&slot=b', {
        scroll: false,
      }),
    );
    expect(agir()).toBeDisabled();
    await act(async () => land());
    expect(await screen.findByText('Página nova')).toBeInTheDocument();
    await waitFor(() => expect(agir()).toBeEnabled());
  });

  it('href igual ao endereço atual: não navega de novo (a resposta da action já relê)', async () => {
    action.mockResolvedValue({ ok: true, href: '/admin/slots?slot=a&date=2026-12-17' });
    render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <Button selection="slot:a" />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    await waitFor(() => expect(agir()).toBeEnabled());
    expect(replace).not.toHaveBeenCalled();
  });

  it('falha com href e feedbackKey: navega e o banner fica com a seleção de destino', async () => {
    const target = 'new:r:14:00-16:00';
    action.mockResolvedValue({
      ok: false,
      refresh: true,
      banner: { tone: 'error', title: 'Slot não encontrado.' },
      href: '/admin/slots?date=2026-12-17&resource=r&start=14:00&end=16:00',
      feedbackKey: target,
    });
    render(
      <Router>
        {(href) => (
          // A página que chega traz a seleção de destino no mesmo commit da navegação.
          <AdminFeedbackProvider selectionKey={href ? target : 'slot:a'}>
            <Button selection={href ? target : 'slot:a'} />
            <PanelFeedback selectionKey={href ? target : 'slot:a'} variant="aside" />
          </AdminFeedbackProvider>
        )}
      </Router>,
    );
    await userEvent.setup().click(agir());
    await waitFor(() => expect(replace).toHaveBeenCalledOnce());
    await act(async () => land());
    expect(await screen.findByText('Página nova')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Slot não encontrado.');
  });

  it('falha sem href: fica onde está, banner da seleção e botão de volta', async () => {
    action.mockResolvedValue({
      ok: false,
      refresh: false,
      banner: { tone: 'error', title: 'Não foi possível falar com o servidor.' },
    });
    render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <Button selection="slot:a" />
        <PanelFeedback selectionKey="slot:a" variant="aside" />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível falar com o servidor.',
    );
    expect(replace).not.toHaveBeenCalled();
    await waitFor(() => expect(agir()).toBeEnabled());
  });
});
