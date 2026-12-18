import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, startTransition, Suspense, use, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminActionResult } from '@/lib/admin/mutations';

/*
 * `usePanelAction` sem redirect nas actions (Ruling R13): o sucesso que troca de painel volta com
 * `href`, e o cliente navega com `router.replace` (o caminho de navegação que o contorno da região
 * com chave cobre). Os botões ficam travados até uma página nova chegar (`RegionArrived` monta com
 * outro token), com um teto de tempo para nunca ficarem presos.
 */
let navigateTo: (href: string) => void = () => {};
// Como o do Next: o roteador põe a troca de estado numa transição dele mesmo.
const replace = vi.fn((href: string) => startTransition(() => navigateTo(href)));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  unstable_rethrow: () => {},
}));

import {
  AdminFeedbackProvider,
  NAVIGATION_TIMEOUT_MS,
  PanelFeedback,
  RegionArrived,
  usePanelAction,
} from './panel-feedback';
import { PanelFocus, takeSheetMutation } from './panel/panel-focus';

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

/**
 * A região da página que a navegação busca: fica suspensa até `land()`, como o RSC chegando, e
 * avisa o provedor quando monta (o token da resposta, como o `regionKey` da página).
 */
let land: () => void = () => {};
let arrival = Promise.resolve();
function Region({ href }: { href: string | null }) {
  if (href) use(arrival);
  return (
    <>
      {href && <p>Página nova</p>}
      <RegionArrived token={href ?? 'inicial'} href={href ?? ORIGIN} />
    </>
  );
}

/** Um roteador mínimo: `replace` troca a URL numa transição e a região nova suspende. */
function Router({ children }: { children: (href: string | null) => ReactNode }) {
  const [href, setHref] = useState<string | null>(null);
  navigateTo = setHref;
  return <>{children(href)}</>;
}

/** A região com chave da página: um limite de Suspense novo a cada resposta. */
const region = (href: string | null) => (
  <Suspense key={href ?? 'inicial'} fallback={<p>Carregando</p>}>
    <Region href={href} />
  </Suspense>
);

/** O endereço em que a mutação é disparada (a página que a resposta da action relê). */
const ORIGIN = '/admin/slots?date=2026-12-17&slot=a';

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
        {(href) => (
          <AdminFeedbackProvider selectionKey="slot:a">
            <Button selection="slot:a" />
            {region(href)}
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
            {region(href)}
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

  it('a página nunca chega: os botões destravam depois do teto de tempo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      action.mockResolvedValue({ ok: true, href: '/admin/slots?date=2026-12-17&slot=b' });
      render(
        <Router>
          {(href) => (
            <AdminFeedbackProvider selectionKey="slot:a">
              <Button selection="slot:a" />
              {region(href)}
            </AdminFeedbackProvider>
          )}
        </Router>,
      );
      await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(agir());
      await waitFor(() => expect(replace).toHaveBeenCalledOnce());
      expect(agir()).toBeDisabled();
      await act(async () => vi.advanceTimersByTime(NAVIGATION_TIMEOUT_MS));
      expect(agir()).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('remover no desktop: o foco vai para a nota verde da página que chegou, não para o título', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({ matches: query.includes('min-width') })),
    );
    const target = '/admin/slots?date=2026-12-17&resource=r&start=20:00&end=21:00&note=removed';
    action.mockResolvedValue({ ok: true, href: target });
    /** A região com o painel: o slot antes; o novo slot com a nota depois de chegar. */
    function Panel({ href }: { href: string | null }) {
      if (href) use(arrival);
      return (
        <>
          {/* O botão está na região: desmonta com a resposta, e o foco cai no body. */}
          {!href && <Button selection="slot:a" />}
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
            stateHref={href ?? '/admin/slots?date=2026-12-17&slot=a'}
            targetId="panel-heading"
            feedbackIds={['aside-panel-feedback', 'aside-panel-notice']}
          />
          <RegionArrived token={href ?? 'inicial'} href={href ?? ORIGIN} />
        </>
      );
    }
    try {
      render(
        <Router>
          {(href) => (
            <AdminFeedbackProvider selectionKey={href ? 'new:r:20:00-21:00' : 'slot:a'}>
              <Suspense key={href ?? 'inicial'} fallback={<p>Carregando</p>}>
                <Panel href={href} />
              </Suspense>
            </AdminFeedbackProvider>
          )}
        </Router>,
      );
      await userEvent.setup().click(agir());
      await waitFor(() => expect(replace).toHaveBeenCalledOnce());
      await act(async () => land());
      expect(await screen.findByRole('status')).toHaveFocus();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a página chega sem "ping" do React (dados prontos, transição parada): o provedor a destrava sozinho', async () => {
    // O que a sonda de produção mostrou: o RSC chega, mas a transição da navegação não comita (nem
    // a URL muda) até OUTRA atualização qualquer acontecer. Aqui: o roteador suspende FORA de um
    // limite novo (a transição segura a tela velha) numa promessa que nunca resolve; o dado fica
    // pronto (`ready`) sem avisar o React. Só uma atualização nova faz o React tentar de novo.
    let ready = false;
    const never = new Promise<void>(() => {});
    function HeldRouter({ children }: { children: (href: string | null) => ReactNode }) {
      const [href, setHref] = useState<string | null>(null);
      navigateTo = setHref;
      if (href && !ready) use(never);
      return <>{children(href)}</>;
    }
    action.mockResolvedValue({ ok: true, href: '/admin/slots?date=2026-12-17&slot=b' });
    render(
      <Suspense fallback={<p>Carregando</p>}>
        <HeldRouter>
          {(href) => (
            <AdminFeedbackProvider selectionKey="slot:a">
              <Button selection="slot:a" />
              {href && <p>Página nova</p>}
              <RegionArrived token={href ?? 'inicial'} href={href ?? ORIGIN} />
            </AdminFeedbackProvider>
          )}
        </HeldRouter>
      </Suspense>,
    );
    await userEvent.setup().click(agir());
    await waitFor(() => expect(replace).toHaveBeenCalledOnce());
    ready = true;
    expect(await screen.findByText('Página nova', {}, { timeout: 1000 })).toBeInTheDocument();
    await waitFor(() => expect(agir()).toBeEnabled());
  });

  it('a navegação sai numa tarefa nova (como um clique), não dentro do commit da action', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    try {
      action.mockResolvedValue({ ok: true, href: '/admin/slots?date=2026-12-17&slot=b' });
      render(
        <AdminFeedbackProvider selectionKey="slot:a">
          <Button selection="slot:a" />
          <RegionArrived token="inicial" href={ORIGIN} />
        </AdminFeedbackProvider>,
      );
      await act(async () => {
        agir().closest('form')!.requestSubmit();
        await Promise.resolve();
      });
      await act(async () => {
        for (let i = 0; i < 10; i += 1) await Promise.resolve();
      });
      expect(replace).not.toHaveBeenCalled();
      await act(async () => vi.advanceTimersByTime(0));
      expect(replace).toHaveBeenCalledWith('/admin/slots?date=2026-12-17&slot=b', {
        scroll: false,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('a resposta da própria action (outro token, mesmo endereço) chega no meio: continua travado e empurrando', async () => {
    let ready = false;
    const never = new Promise<void>(() => {});
    let respond: () => void = () => {};
    /** A região que a resposta revalidada da action monta: token novo, endereço de origem. */
    function ActionResponse() {
      const [n, setN] = useState(0);
      respond = () => setN((v) => v + 1);
      return n > 0 ? <RegionArrived token={`acao-${n}`} href={ORIGIN} /> : null;
    }
    function HeldRouter({ children }: { children: (href: string | null) => ReactNode }) {
      const [href, setHref] = useState<string | null>(null);
      navigateTo = setHref;
      if (href && !ready) use(never);
      return <>{children(href)}</>;
    }
    action.mockResolvedValue({ ok: true, href: '/admin/slots?date=2026-12-17&slot=b' });
    render(
      <Suspense fallback={<p>Carregando</p>}>
        <HeldRouter>
          {(href) => (
            <AdminFeedbackProvider selectionKey="slot:a">
              <Button selection="slot:a" />
              <ActionResponse />
              {href && <p>Página nova</p>}
              <RegionArrived token={href ?? 'inicial'} href={href ?? ORIGIN} />
            </AdminFeedbackProvider>
          )}
        </HeldRouter>
      </Suspense>,
    );
    await userEvent.setup().click(agir());
    await waitFor(() => expect(replace).toHaveBeenCalledOnce());
    await act(async () => respond());
    expect(agir()).toBeDisabled();
    ready = true;
    expect(await screen.findByText('Página nova', {}, { timeout: 1000 })).toBeInTheDocument();
    await waitFor(() => expect(agir()).toBeEnabled());
  });

  it('o usuário abre outra página no meio da navegação: destrava e a mutação não vale mais', async () => {
    let other: () => void = () => {};
    function Elsewhere() {
      const [shown, setShown] = useState(false);
      other = () => setShown(true);
      return shown ? (
        <RegionArrived token="outra" href="/admin/slots?date=2026-12-17&slot=c" />
      ) : null;
    }
    const target = '/admin/slots?date=2026-12-17&slot=b';
    action.mockResolvedValue({ ok: true, href: target });
    render(
      <AdminFeedbackProvider selectionKey="slot:a">
        <Button selection="slot:a" />
        <Elsewhere />
        <RegionArrived token="inicial" href={ORIGIN} />
      </AdminFeedbackProvider>,
    );
    await userEvent.setup().click(agir());
    await waitFor(() => expect(replace).toHaveBeenCalledOnce());
    expect(agir()).toBeDisabled();
    await act(async () => other());
    await waitFor(() => expect(agir()).toBeEnabled());
    // A cópia da folha também foi descartada: a página pedida não abre mais "como resultado".
    expect(takeSheetMutation(target)).toBe(false);
  });

  it('o teto de tempo descarta as duas cópias da mutação (desktop e folha)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const target = '/admin/slots?date=2026-12-17&slot=b';
      action.mockResolvedValue({ ok: true, href: target });
      render(
        <AdminFeedbackProvider selectionKey="slot:a">
          <Button selection="slot:a" />
          <RegionArrived token="inicial" href={ORIGIN} />
        </AdminFeedbackProvider>,
      );
      await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(agir());
      await waitFor(() => expect(replace).toHaveBeenCalledOnce());
      await act(async () => vi.advanceTimersByTime(NAVIGATION_TIMEOUT_MS));
      expect(agir()).toBeEnabled();
      expect(takeSheetMutation(target)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
