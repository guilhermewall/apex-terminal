import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * A região com chave do admin remonta a cada resposta (contorno de navegação), e o foco cai no
 * <body> (R10). PanelFocus lembra a última seleção entre remontagens (estado do módulo) e, quando
 * ela muda, leva o foco ao título do painel. Cada teste importa um módulo novo (memória zerada).
 */
async function load() {
  vi.resetModules();
  return (await import('./panel-focus')).PanelFocus;
}

function viewport(desktop: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({ matches: query.includes('min-width') ? desktop : !desktop })),
  );
}

/** Uma "resposta" da página: a região inteira monta de novo, com o título e o efeito. */
function region(PanelFocus: Awaited<ReturnType<typeof load>>, key: string) {
  return (
    <div>
      <h2 id="panel-heading" tabIndex={-1}>
        Painel {key}
      </h2>
      <PanelFocus selectionKey={key} targetId="panel-heading" />
    </div>
  );
}

const heading = () => document.getElementById('panel-heading');

beforeEach(() => viewport(true));
afterEach(() => vi.unstubAllGlobals());

describe('PanelFocus', () => {
  it('primeira carga (com ou sem seleção): não rouba o foco', async () => {
    const PanelFocus = await load();
    render(region(PanelFocus, 'slot:a'));
    expect(document.body).toHaveFocus();
  });

  it('a seleção mudou e o foco caiu no body: vai para o título do painel', async () => {
    const PanelFocus = await load();
    const first = render(region(PanelFocus, 'none'));
    first.unmount();
    render(region(PanelFocus, 'slot:a'));
    expect(heading()).toHaveFocus();
  });

  it('de um slot para outro, e para um novo slot', async () => {
    const PanelFocus = await load();
    render(region(PanelFocus, 'slot:a')).unmount();
    const second = render(region(PanelFocus, 'slot:b'));
    expect(heading()).toHaveFocus();
    second.unmount();
    render(region(PanelFocus, 'new:r:10:00-11:00'));
    expect(heading()).toHaveFocus();
  });

  it('mesma seleção (troca de dia, atualização): não move o foco', async () => {
    const PanelFocus = await load();
    render(region(PanelFocus, 'new:r:10:00-11:00')).unmount();
    render(region(PanelFocus, 'new:r:10:00-11:00'));
    expect(document.body).toHaveFocus();
  });

  it('seleção desfeita (nenhuma): não move o foco', async () => {
    const PanelFocus = await load();
    render(region(PanelFocus, 'slot:a')).unmount();
    render(region(PanelFocus, 'none'));
    expect(document.body).toHaveFocus();
  });

  it('o foco está em outro controle (campo de data): não rouba', async () => {
    const PanelFocus = await load();
    render(region(PanelFocus, 'slot:a')).unmount();
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();
    render(region(PanelFocus, 'slot:b'));
    expect(input).toHaveFocus();
    input.remove();
  });

  it('no celular não age: a folha (Radix) cuida do foco', async () => {
    viewport(false);
    const PanelFocus = await load();
    render(region(PanelFocus, 'slot:a')).unmount();
    render(region(PanelFocus, 'slot:b'));
    expect(document.body).toHaveFocus();
  });
});
