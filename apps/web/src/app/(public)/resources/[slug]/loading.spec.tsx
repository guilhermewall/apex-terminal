import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ResourceLoading from './loading';

describe('ResourceLoading', () => {
  it('o mesmo painel em skeleton, anunciado uma vez, sem CTA nem link', () => {
    render(<ResourceLoading />);
    const busy = screen.getByLabelText('Carregando o recurso');
    expect(busy).toHaveAttribute('aria-busy', 'true');
    expect(screen.getAllByLabelText('Carregando o recurso')).toHaveLength(1);
    expect(screen.queryByRole('link')).toBeNull();
    // Mosaico do desktop: a grade 4×2 do protótipo.
    expect(document.querySelector('.grid-rows-\\[repeat\\(2\\,190px\\)\\]')).not.toBeNull();
    expect(document.querySelectorAll('.skeleton').length).toBeGreaterThan(5);
  });
});
