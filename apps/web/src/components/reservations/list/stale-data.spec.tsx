import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

import { KeepLastData, NetworkBannerSlot } from './stale-data';

const page = (label: string) => (
  <div>
    <NetworkBannerSlot />
    <p>{label}</p>
  </div>
);

beforeEach(() => refresh.mockReset());

describe('KeepLastData', () => {
  it('com dados: mostra a página e nenhum banner', () => {
    render(
      <KeepLastData status="ok" fetchedAt="2026-12-17T17:02:00Z">
        {page('dados das 14:02')}
      </KeepLastData>,
    );
    expect(screen.getByText('dados das 14:02')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('falha num refresh: os dados anteriores continuam, com o banner e a hora deles', () => {
    const { rerender } = render(
      <KeepLastData status="ok" fetchedAt="2026-12-17T17:02:00Z">
        {page('dados das 14:02')}
      </KeepLastData>,
    );
    rerender(<KeepLastData status="error">{page('sem dados')}</KeepLastData>);

    expect(screen.getByText('dados das 14:02')).toBeInTheDocument();
    expect(screen.queryByText('sem dados')).not.toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível atualizar as reservas.');
    expect(alert).toHaveTextContent(
      'A API não respondeu depois de 3 tentativas. Você está vendo os dados das 14:02.',
    );
  });

  it('a volta da API troca os dados antigos pelos novos e some com o banner', () => {
    const { rerender } = render(
      <KeepLastData status="ok" fetchedAt="2026-12-17T17:02:00Z">
        {page('antigos')}
      </KeepLastData>,
    );
    rerender(<KeepLastData status="error">{page('sem dados')}</KeepLastData>);
    rerender(
      <KeepLastData status="ok" fetchedAt="2026-12-17T17:10:00Z">
        {page('novos')}
      </KeepLastData>,
    );
    expect(screen.getByText('novos')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('falha no primeiro carregamento e depois a API volta: mostra os dados, sem banner', () => {
    const { rerender } = render(<KeepLastData status="error">{page('sem dados')}</KeepLastData>);
    rerender(
      <KeepLastData status="ok" fetchedAt="2026-12-17T17:10:00Z">
        {page('novos')}
      </KeepLastData>,
    );
    expect(screen.getByText('novos')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('falha logo no primeiro carregamento: banner sem hora e a página sem dados', () => {
    render(<KeepLastData status="error">{page('sem dados')}</KeepLastData>);
    expect(screen.getByText('sem dados')).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('A API não respondeu depois de 3 tentativas.');
    expect(alert).not.toHaveTextContent('Você está vendo');
  });

  it('"Tentar novamente" refaz a página no servidor (router.refresh)', async () => {
    render(<KeepLastData status="error">{page('sem dados')}</KeepLastData>);
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
