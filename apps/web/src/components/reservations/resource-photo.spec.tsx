import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ResourcePhoto } from './resource-photo';

describe('ResourcePhoto', () => {
  it('com src, renderiza a imagem (next/image) com o alt', () => {
    render(
      <ResourcePhoto
        variant="cover"
        photo={{ src: '/resources/gate-e2/cover.webp', alt: 'Gate E2', caption: 'Gate E2' }}
      />,
    );
    const img = screen.getByRole('img', { name: 'Gate E2' });
    expect(img.getAttribute('src')).toContain('gate-e2');
    expect(document.querySelector('[data-picture-slot]')).toBeNull();
  });

  it('sem src, mostra o placeholder do protótipo (data-picture-slot) com a legenda', () => {
    render(
      <ResourcePhoto
        variant="strip"
        photo={{ src: null, alt: 'Gate E2', caption: 'Gate E2 — Terminal 2' }}
      />,
    );
    const slot = document.querySelector('[data-picture-slot]') as HTMLElement;
    expect(slot).toHaveTextContent('Gate E2 — Terminal 2');
    expect(slot.className).toContain('bg-photo-placeholder');
    expect(slot.className).toContain('text-photo-placeholder-text');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('serviço na capa: ícone em fundo tint, sem legenda', () => {
    const { container } = render(
      <ResourcePhoto
        variant="cover"
        photo={{ src: null, alt: 'Handling', serviceIcon: 'HANDLING' }}
      />,
    );
    const tile = container.querySelector('[data-service-icon="HANDLING"]') as HTMLElement;
    expect(tile.className).toContain('bg-tint');
    expect(tile.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
