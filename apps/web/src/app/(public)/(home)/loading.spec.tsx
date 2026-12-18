import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/resources/photo', () => ({
  resolveHomePhoto: () => ({ src: null, alt: 'Pátio', caption: 'Pátio' }),
}));

import HomeLoading from './loading';

describe('HomeLoading', () => {
  it('faixa real, busca e resultados em skeleton, anunciados uma vez', () => {
    render(<HomeLoading />);
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Salas, gates e hangares no horário do seu voo',
      }),
    ).toBeInTheDocument();
    const busy = screen.getByLabelText('Carregando horários livres');
    expect(busy).toHaveAttribute('aria-busy', 'true');
    expect(screen.getAllByLabelText('Carregando horários livres')).toHaveLength(1);
    expect(document.querySelector('#recursos')).not.toBeNull();
    // Sem sessão conhecida ainda: nenhum botão de conta ("Entrar" ou "Minhas reservas").
    expect(screen.queryByRole('link', { name: /Entrar|Minhas reservas/ })).toBeNull();
  });
});
