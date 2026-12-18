import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ResultsSkeleton, SearchFormSkeleton } from './results-skeleton';

describe('ResultsSkeleton', () => {
  it('anuncia o carregamento dos horários, com desktop e celular', () => {
    render(<ResultsSkeleton />);
    const busy = screen.getByLabelText('Carregando horários livres');
    expect(busy).toHaveAttribute('aria-busy', 'true');
    expect(busy.querySelector('[data-results="desktop"]')).toHaveClass('hidden', 'md:block');
    expect(busy.querySelector('[data-results="mobile"]')).toHaveClass('md:hidden');
    expect(busy.querySelectorAll('.skeleton').length).toBeGreaterThan(10);
  });

  it('dentro de algo que já anuncia (loading.tsx), não anuncia de novo', () => {
    render(<ResultsSkeleton announce={false} />);
    expect(screen.queryByLabelText('Carregando horários livres')).toBeNull();
  });

  it('lugar do card de busca no carregamento da página', () => {
    const { container } = render(<SearchFormSkeleton />);
    expect(container.querySelectorAll('[aria-hidden="true"].skeleton').length).toBeGreaterThan(0);
  });
});
