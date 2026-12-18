import { render, screen } from '@testing-library/react';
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
async function loadModule() {
  vi.resetModules();
  return import('./panel-focus');
}

function viewport(desktop: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({ matches: query.includes('min-width') ? desktop : !desktop })),
  );
}

/** Uma "resposta" da página: a região inteira monta de novo, com o título e o efeito. */
function region(
  PanelFocus: Awaited<ReturnType<typeof load>>,
  key: string,
  extra?: { feedback?: boolean; field?: boolean; href?: string },
) {
  return (
    <div>
      <div id="panel-box">
        {extra?.feedback && (
          <p id="panel-feedback" tabIndex={-1} role="alert">
            Falhou
          </p>
        )}
        <h2 id="panel-heading" tabIndex={-1}>
          Painel {key}
        </h2>
        {extra?.field && <select id="panel-field" aria-label="Recurso" />}
        <button type="button">Ação</button>
      </div>
      <button type="button">Fora do painel</button>
      <PanelFocus
        selectionKey={key}
        stateHref={extra?.href ?? `/admin/slots?k=${key}`}
        targetId="panel-heading"
        containerId="panel-box"
        feedbackIds={['panel-feedback']}
      />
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

  it('depois de uma mutação, mesma seleção: o foco vai para o banner do resultado', async () => {
    const { PanelFocus, markPanelMutation } = await loadModule();
    render(region(PanelFocus, 'slot:a')).unmount();
    markPanelMutation();
    render(region(PanelFocus, 'slot:a', { feedback: true }));
    expect(document.getElementById('panel-feedback')).toHaveFocus();
  });

  it('depois de uma mutação sem banner (check-in feito): o título do painel', async () => {
    const { PanelFocus, markPanelMutation } = await loadModule();
    render(region(PanelFocus, 'slot:a')).unmount();
    markPanelMutation();
    render(region(PanelFocus, 'slot:a'));
    expect(heading()).toHaveFocus();
  });

  it('a mutação só vale uma vez: a remontagem seguinte não mexe se o foco saiu do painel', async () => {
    const { PanelFocus, markPanelMutation } = await loadModule();
    render(region(PanelFocus, 'slot:a')).unmount();
    markPanelMutation();
    const second = render(region(PanelFocus, 'slot:a'));
    screen.getByRole('button', { name: 'Fora do painel' }).focus();
    second.unmount();
    render(region(PanelFocus, 'slot:a'));
    expect(document.body).toHaveFocus();
  });

  it('um controle do painel navegou (Recurso, keepPanelFocus): o foco volta para ele', async () => {
    const { PanelFocus, keepPanelFocus } = await loadModule();
    const first = render(region(PanelFocus, 'new:a:10:00-11:00', { field: true }));
    document.getElementById('panel-field')!.focus();
    keepPanelFocus('new:b:10:00-11:00');
    first.unmount();
    render(region(PanelFocus, 'new:b:10:00-11:00', { field: true }));
    expect(document.getElementById('panel-field')).toHaveFocus();
  });

  it('seleção nova no mapa com o foco ainda no painel (Safari não foca o botão): o título', async () => {
    const PanelFocus = await load();
    const first = render(region(PanelFocus, 'new:a:10:00-11:00', { field: true }));
    document.getElementById('panel-field')!.focus();
    first.unmount();
    render(region(PanelFocus, 'new:b:10:00-11:00', { field: true }));
    expect(heading()).toHaveFocus();
  });

  it('mutação que navega: a resposta da action (outro endereço) não consome; o destino mostra o resultado', async () => {
    const { PanelFocus, markPanelMutation, expectPanelAt } = await loadModule();
    render(region(PanelFocus, 'slot:a', { href: '/admin/slots?date=d&slot=a' })).unmount();
    markPanelMutation();
    expectPanelAt('/admin/slots?date=d&slot=a&note=confirmed&rejected=1');
    render(region(PanelFocus, 'slot:a', { href: '/admin/slots?date=d&slot=a' })).unmount();
    render(
      region(PanelFocus, 'slot:a', {
        feedback: true,
        href: '/admin/slots?date=d&slot=a&note=confirmed&rejected=1',
      }),
    );
    expect(document.getElementById('panel-feedback')).toHaveFocus();
  });

  it('a navegação terminou sem chegar ao destino: a mutação não vale para depois', async () => {
    const { PanelFocus, markPanelMutation, expectPanelAt, endPanelNavigation } = await loadModule();
    render(region(PanelFocus, 'slot:a')).unmount();
    markPanelMutation();
    expectPanelAt('/admin/slots?date=d&slot=b');
    endPanelNavigation();
    render(region(PanelFocus, 'slot:a', { feedback: true }));
    expect(document.body).toHaveFocus();
  });

  it('o foco estava num controle do painel que sumiu: o título', async () => {
    const PanelFocus = await load();
    const first = render(region(PanelFocus, 'slot:a'));
    screen.getByRole('button', { name: 'Ação' }).focus();
    first.unmount();
    render(region(PanelFocus, 'slot:a'));
    expect(heading()).toHaveFocus();
  });
});
