import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScrollToPanel } from './scroll-to-panel';

/*
 * Seta "ir para o painel" (pedido do usuário; o protótipo não tem): no desktop empilhado, o painel
 * fica abaixo do mapa e o clique num slot não mostra nada na tela.
 */
let observed: { callback: IntersectionObserverCallback; target: Element | null } | null = null;
class FakeObserver {
  constructor(callback: IntersectionObserverCallback) {
    observed = { callback, target: null };
  }
  observe(target: Element) {
    observed!.target = target;
  }
  disconnect() {}
  unobserve() {}
  takeRecords() {
    return [];
  }
}
const intersect = (isIntersecting: boolean) =>
  act(() =>
    observed!.callback(
      [{ isIntersecting, target: observed!.target } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  );

let media: Record<string, boolean>;
const scrollIntoView = vi.fn();

/** O mapa em cima e o painel embaixo (empilhado) ou ao lado. */
function Layout({ stacked = true, selectionKey = 'slot:a', label = 'Ver detalhes do slot' }) {
  return (
    <div>
      <div id="board-column" />
      <aside id="selection-panel" data-stacked={stacked}>
        <h2 id="panel-heading" tabIndex={-1}>
          Hangar 3
        </h2>
        <ScrollToPanel
          selectionKey={selectionKey}
          panelId="selection-panel"
          aboveId="board-column"
          headingId="panel-heading"
          label={label}
        />
      </aside>
    </div>
  );
}

beforeEach(() => {
  observed = null;
  media = { '(min-width: 48rem)': true, '(prefers-reduced-motion: reduce)': false };
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({ matches: media[query] ?? false })),
  );
  scrollIntoView.mockReset();
  Element.prototype.scrollIntoView = scrollIntoView;
  // Empilhado: o topo do painel abaixo do fim do mapa; lado a lado: no mesmo topo.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const stacked = document.getElementById('selection-panel')?.dataset.stacked === 'true';
    const top = this.id === 'selection-panel' ? (stacked ? 1594 : 200) : 200;
    return { top, bottom: top + 1200, left: 0, right: 0, width: 0, height: 1200 } as DOMRect;
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const arrow = () => screen.queryByRole('button', { name: 'Ver detalhes do slot' });

describe('ScrollToPanel', () => {
  it('desktop empilhado com o painel fora da tela: mostra a seta navy', () => {
    render(<Layout />);
    intersect(false);
    const button = arrow()!;
    expect(button.className).toContain('bg-navy');
    expect(button.className).toContain('fixed');
    expect(button.className).toContain('size-11');
  });

  it('vai por portal para o <body>, fora do <aside> (o filtro do aside prenderia o fixed)', () => {
    render(<Layout />);
    intersect(false);
    const button = arrow()!;
    expect(button.parentElement).toBe(document.body);
    expect(document.getElementById('selection-panel')!.contains(button)).toBe(false);
  });

  it('painel visível: some (e não volta ao rolar de novo para cima)', () => {
    render(<Layout />);
    intersect(false);
    expect(arrow()).not.toBeNull();
    intersect(true);
    expect(arrow()).toBeNull();
    intersect(false);
    expect(arrow()).toBeNull();
  });

  it('clique: rola até o painel (suave) e foca o título', async () => {
    render(<Layout />);
    intersect(false);
    await userEvent.setup().click(arrow()!);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(screen.getByRole('heading', { name: 'Hangar 3' })).toHaveFocus();
    expect(arrow()).toBeNull();
  });

  it('com movimento reduzido: rola sem animação', async () => {
    media['(prefers-reduced-motion: reduce)'] = true;
    render(<Layout />);
    intersect(false);
    await userEvent.setup().click(arrow()!);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
  });

  it('lado a lado (painel ao lado do mapa): não aparece', () => {
    render(<Layout stacked={false} />);
    if (observed) intersect(false);
    expect(arrow()).toBeNull();
  });

  it('a janela muda de largura: some quando o painel vai para o lado, volta quando empilha', () => {
    render(<Layout />);
    intersect(false);
    expect(arrow()).not.toBeNull();
    document.getElementById('selection-panel')!.dataset.stacked = 'false';
    act(() => void window.dispatchEvent(new Event('resize')));
    expect(arrow()).toBeNull();
    document.getElementById('selection-panel')!.dataset.stacked = 'true';
    act(() => void window.dispatchEvent(new Event('resize')));
    expect(arrow()).not.toBeNull();
  });

  it('celular (a folha cuida do slot): não aparece', () => {
    media['(min-width: 48rem)'] = false;
    render(<Layout />);
    if (observed) intersect(false);
    expect(arrow()).toBeNull();
  });

  it('sem seleção: não aparece', () => {
    render(<Layout selectionKey="none" />);
    if (observed) intersect(false);
    expect(arrow()).toBeNull();
  });

  it('o rótulo vem do painel ("Ver novo slot" no formulário de novo slot)', () => {
    render(<Layout label="Ver novo slot" />);
    intersect(false);
    expect(screen.getByRole('button', { name: 'Ver novo slot' })).toBeInTheDocument();
  });
});
