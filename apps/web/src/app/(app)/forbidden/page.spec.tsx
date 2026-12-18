import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/forbidden' }));
const getShellUser = vi.fn();
vi.mock('@/lib/auth/current-user', () => ({ getShellUser: () => getShellUser() }));
vi.mock('../logout-action', () => ({ logoutAction: vi.fn() }));

import ForbiddenPage from './page';

const show = async (from?: string) => {
  const ui = await ForbiddenPage({ searchParams: Promise.resolve(from ? { from } : {}) });
  render(ui);
  return screen.getByRole('alert');
};

beforeEach(() => getShellUser.mockReset());

describe('/forbidden', () => {
  it('VIEWER em Slots: fala de gestão de slots, não de reservas', async () => {
    getShellUser.mockResolvedValue({ role: 'VIEWER' });
    const card = await show('/admin/slots');
    expect(card).toHaveTextContent(
      'Seu acesso é de leitura. A gestão de slots fica com os administradores do terminal.',
    );
    expect(card).not.toHaveTextContent('check-in');
  });

  it('AGENT em Slots: texto de agente', async () => {
    getShellUser.mockResolvedValue({ role: 'AGENT' });
    expect(await show('/admin/slots')).toHaveTextContent(
      'Seu acesso é de agente. A gestão de slots fica com os administradores do terminal.',
    );
  });

  it('VIEWER em outra ação: mantém o texto de reservas', async () => {
    getShellUser.mockResolvedValue({ role: 'VIEWER' });
    expect(await show('/reservations/new')).toHaveTextContent(
      'Seu acesso é de leitura. Confirmar, fazer check-in, concluir e cancelar reservas ficam com agentes e administradores do terminal.',
    );
  });
});
