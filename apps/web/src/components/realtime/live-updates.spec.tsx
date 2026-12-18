import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveConnectionState, LiveSignal } from './use-live-connection';

/*
 * <LiveUpdates>: filtra os eventos do tempo real, agrupa numa `router.refresh()` por 500 ms e
 * adia o refresh enquanto a pessoa digita dentro de <main>, há um diálogo aberto ou a página pede
 * (`paused`). A conexão em si (`useLiveConnection`) é testada à parte; aqui ela é controlada.
 */
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

const conn = vi.hoisted(() => ({
  state: 'live' as LiveConnectionState,
  emit: (() => {}) as (signal: LiveSignal) => void,
}));
vi.mock('./use-live-connection', () => ({
  useLiveConnection: (onSignal: (signal: LiveSignal) => void) => {
    conn.emit = onSignal;
    return conn.state;
  },
}));

import { LiveIndicator, LiveUpdates } from './live-updates';

const SLOT = '7d0c1f7e-4c2a-4b8e-9a51-2f0d3c4b5a61';
const MINE = 'c0000000-0000-4000-8000-000000000001';
const OTHER = 'c0000000-0000-4000-8000-000000000002';
const event = (reservationId: string | null, type = 'reservation.confirmed') =>
  ({ type, slotId: SLOT, reservationId, occurredAt: '2026-12-18T12:00:00.000Z' }) as LiveSignal;

const emit = (signal: LiveSignal) => act(() => conn.emit(signal));
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockReset();
  refresh.mockImplementation(() => {});
  conn.state = 'live';
});

afterEach(() => {
  vi.useRealTimers();
});

describe('LiveUpdates: refresh', () => {
  it('4 eventos em 100 ms viram uma só router.refresh(), ao fim da janela de 500 ms', () => {
    render(<LiveUpdates match="all" />);
    for (const ms of [0, 33, 33, 34]) {
      advance(ms);
      emit(event(MINE));
    }
    advance(399);
    expect(refresh).not.toHaveBeenCalled();
    advance(1);
    expect(refresh).toHaveBeenCalledTimes(1);

    advance(5000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('um evento depois da janela abre outra janela (outro refresh)', () => {
    render(<LiveUpdates match="all" />);
    emit(event(MINE));
    advance(500);
    emit(event(OTHER, 'slot.created'));
    advance(500);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('com match de uma reserva: evento de outra reserva (ou só de slot) não relê', () => {
    render(<LiveUpdates match={{ reservationId: MINE }} />);
    emit(event(OTHER));
    emit(event(null, 'slot.removed'));
    advance(1000);
    expect(refresh).not.toHaveBeenCalled();

    emit(event(MINE, 'reservation.cancelled'));
    advance(500);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('resync relê sempre, qualquer que seja o match', () => {
    render(<LiveUpdates match={{ reservationId: MINE }} />);
    emit({ type: 'resync' });
    advance(500);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('foco num campo editável dentro de <main>: adia até o focusout e relê uma vez', () => {
    render(
      <main>
        <LiveUpdates match="all" />
        <input aria-label="Início" />
        <input aria-label="Fim" />
        <button type="button">Criar</button>
      </main>,
    );
    act(() => screen.getByLabelText('Início').focus());
    emit(event(MINE));
    advance(500);
    emit(event(OTHER));
    advance(5000);
    expect(refresh).not.toHaveBeenCalled();

    // Passar para outro campo não conta como sair: continua adiado.
    act(() => screen.getByLabelText('Fim').focus());
    advance(100);
    expect(refresh).not.toHaveBeenCalled();

    act(() => screen.getByRole('button', { name: 'Criar' }).focus());
    advance(0);
    expect(refresh).toHaveBeenCalledTimes(1);
    advance(5000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('foco num campo fora de <main> não adia', () => {
    render(
      <>
        <input aria-label="Busca" />
        <main>
          <LiveUpdates match="all" />
        </main>
      </>,
    );
    act(() => screen.getByLabelText('Busca').focus());
    emit(event(MINE));
    advance(500);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('foco num botão dentro de <main> não adia', () => {
    render(
      <main>
        <LiveUpdates match="all" />
        <button type="button">Agir</button>
      </main>,
    );
    act(() => screen.getByRole('button').focus());
    emit(event(MINE));
    advance(500);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('diálogo aberto: adia até ele fechar', async () => {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('data-state', 'open');
    document.body.append(dialog);
    render(<LiveUpdates match={{ reservationId: MINE }} />);

    emit(event(MINE));
    advance(2000);
    expect(refresh).not.toHaveBeenCalled();

    await act(async () => {
      dialog.setAttribute('data-state', 'closed');
      await Promise.resolve(); // o MutationObserver entrega numa microtarefa
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    dialog.remove();
  });

  it('diálogo que sai do DOM ao fechar (portal do Radix) também solta', async () => {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('data-state', 'open');
    document.body.append(dialog);
    render(<LiveUpdates match="all" />);
    emit(event(MINE));
    advance(500);
    expect(refresh).not.toHaveBeenCalled();

    await act(async () => {
      dialog.remove();
      await Promise.resolve();
    });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('paused (ex.: mutação do admin no ar): adia até soltar', () => {
    const { rerender } = render(<LiveUpdates match="all" paused />);
    emit(event(MINE));
    advance(2000);
    expect(refresh).not.toHaveBeenCalled();

    rerender(<LiveUpdates match="all" paused={false} />);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  /** O refresh do teste troca a região inteira (o que a releitura faz com o `<Suspense key>`). */
  function remountOnRefresh(region: HTMLElement, html: string) {
    refresh.mockImplementation(() => {
      region.innerHTML = html;
    });
  }
  const flushObserver = () => act(async () => await Promise.resolve());

  it('depois do refresh, devolve o foco ao elemento de mesmo id (sem rolar a tela)', async () => {
    render(
      <main>
        <LiveUpdates match="all" />
        <div data-testid="region">
          <button id="slot-a" type="button">
            Slot A
          </button>
        </div>
      </main>,
    );
    const region = screen.getByTestId('region');
    remountOnRefresh(region, '<button id="slot-a" type="button">Slot A novo</button>');
    act(() => screen.getByRole('button', { name: 'Slot A' }).focus());
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');

    emit(event(MINE));
    advance(500);
    await flushObserver();

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Slot A novo' }));
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    focus.mockRestore();
  });

  it('link sem id: devolve o foco ao link de mesmo href', async () => {
    render(
      <main>
        <LiveUpdates match="all" />
        <div data-testid="region">
          <a href="/reservations/1">APX-1</a>
        </div>
      </main>,
    );
    remountOnRefresh(screen.getByTestId('region'), '<a href="/reservations/1">APX-1 (novo)</a>');
    act(() => screen.getByRole('link').focus());

    emit(event(MINE));
    advance(500);
    await flushObserver();

    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'APX-1 (novo)' }));
  });

  it('não rouba o foco se a pessoa o levou para outro lugar antes da região nova chegar', async () => {
    render(
      <main>
        <LiveUpdates match="all" />
        <button type="button">Fora</button>
        <div data-testid="region">
          <button id="slot-a" type="button">
            Slot A
          </button>
        </div>
      </main>,
    );
    const region = screen.getByTestId('region');
    act(() => screen.getByRole('button', { name: 'Slot A' }).focus());
    emit(event(MINE));
    advance(500); // refresh pedido; a região nova ainda não chegou
    act(() => screen.getByRole('button', { name: 'Fora' }).focus());
    await act(async () => {
      region.innerHTML = '<button id="slot-a" type="button">Slot A novo</button>';
      await Promise.resolve();
    });

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Fora' }));
  });

  it('a espera pelo elemento novo tem fim e é limpa no unmount (nenhum timer sobra)', async () => {
    const { unmount } = render(
      <main>
        <LiveUpdates match="all" />
        <button id="slot-a" type="button">
          Slot A
        </button>
      </main>,
    );
    act(() => screen.getByRole('button').focus());
    emit(event(MINE));
    advance(500);
    expect(refresh).toHaveBeenCalledTimes(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('unmount no meio da janela: nenhum refresh e nenhum timer sobra', () => {
    const { unmount } = render(<LiveUpdates match="all" />);
    emit(event(MINE));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    advance(1000);
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('LiveUpdates: indicador', () => {
  const AT = '2026-12-17T17:52:00Z';

  it('sem indicador não renderiza nada visível', () => {
    const { container } = render(<LiveUpdates match="all" />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    ['live', 'Atualizando ao vivo, última às 14:52', 'Ao vivo', 'Atualizando ao vivo'],
    ['reconnecting', 'Reconectando, última às 14:52', 'Reconectando', 'Reconectando'],
    ['offline', 'Atualizado às 14:52', 'Atualizado às 14:52', 'Sem atualização ao vivo'],
    // Ruling P5: conectando aparece como ao vivo (cai para "Reconectando" na primeira falha).
    ['connecting', 'Atualizando ao vivo, última às 14:52', 'Ao vivo', 'Atualizando ao vivo'],
  ] as const)('%s: desktop "%s", compacto "%s"', (state, desktop, compact, announced) => {
    conn.state = state;
    render(
      <LiveUpdates match="all">
        <div data-testid="desktop">
          <LiveIndicator at={AT} />
        </div>
        <div data-testid="mobile">
          <LiveIndicator at={AT} compact />
        </div>
      </LiveUpdates>,
    );
    expect(screen.getByTestId('desktop')).toHaveTextContent(desktop);
    expect(screen.getByTestId('mobile')).toHaveTextContent(compact);
    expect(screen.getByTestId('desktop').querySelector('[aria-live="polite"]')).toHaveTextContent(
      new RegExp(`^${announced}$`),
    );
  });
});
