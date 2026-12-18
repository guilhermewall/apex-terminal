import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Logo } from './logo';

describe('Logo', () => {
  it('desenha o "A" de traço único e o ponto latão do design-tokens.md', () => {
    const { container } = render(<Logo variant="dark" />);
    expect(container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 32 32');
    expect(container.querySelector('path')).toHaveAttribute('d', 'M5 28 L16 5 L25 23 L8 23');
    expect(container.querySelector('circle')).toHaveAttribute('fill', 'var(--color-brass)');
    expect(container).toHaveTextContent('apex terminal');
  });

  it('light: wordmark branco para fundos navy', () => {
    const { container } = render(<Logo variant="light" />);
    expect((container.firstChild as HTMLElement).className).toContain('text-white');
  });
});
