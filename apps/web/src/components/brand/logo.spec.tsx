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

  it('sem "terminal": só o "A" e "apex" (header do MobileList)', () => {
    const { container } = render(<Logo variant="light" size="sm" terminal={false} />);
    expect(container).toHaveTextContent(/^apex$/);
    expect(container.querySelector('svg')).toHaveAttribute('width', '24');
  });

  it('rodapé mobile: 24px com 8px de respiro (MobileHome), header mobile 7px', () => {
    const footer = render(<Logo variant="light" size="footer" />).container
      .firstChild as HTMLElement;
    expect(footer.querySelector('svg')).toHaveAttribute('width', '24');
    expect(footer.classList).toContain('gap-2');
    const header = render(<Logo variant="light" size="sm" />).container.firstChild as HTMLElement;
    expect(header.classList).toContain('gap-[7px]');
  });

  it('rodapé desktop (Home.dc.html:244): 28px, "apex" 21px, respiro 10px', () => {
    const footer = render(<Logo variant="light" size="footerWide" />).container
      .firstChild as HTMLElement;
    expect(footer.querySelector('svg')).toHaveAttribute('width', '28');
    expect(footer.classList).toContain('gap-2.5');
    expect(footer.querySelector('span')).toHaveClass('text-[21px]');
  });
});
