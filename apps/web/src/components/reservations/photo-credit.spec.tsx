import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhotoCredit } from './photo-credit';

const photo = {
  src: '/resources/gate-e2/cover.webp',
  alt: 'Gate E2',
  credit: { author: 'Jakob Rosen', url: 'https://unsplash.com/photos/n9nwEUd2o_Y' },
};

describe('PhotoCredit', () => {
  it('avisa, no nome acessível do link, que ele abre em nova aba', () => {
    render(<PhotoCredit photo={photo} />);
    const link = screen.getByRole('link', { name: /abre em nova aba/i });
    expect(link).toHaveAttribute('href', photo.credit.url);
    expect(link).toHaveAccessibleName(/Foto: Jakob Rosen \/ Unsplash/);
  });

  it('não renderiza sem arquivo ou sem crédito', () => {
    const { container, rerender } = render(<PhotoCredit photo={undefined} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<PhotoCredit photo={{ ...photo, credit: undefined }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
