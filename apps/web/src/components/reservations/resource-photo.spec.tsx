import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ResourcePhoto } from './resource-photo';

// O next/image de verdade, com as props de cada chamada guardadas: o jsdom descarta o
// background-image do blur (um SVG em data URL), então o placeholder é conferido nas props.
const imageProps = vi.hoisted(() => [] as { placeholder?: string; blurDataURL?: string }[]);
vi.mock('next/image', async (importOriginal) => {
  const { default: Real } = await importOriginal<typeof import('next/image')>();
  return {
    default: (props: ComponentProps<typeof Real>) => {
      imageProps.push(props);
      return <Real {...props} />;
    },
  };
});
beforeEach(() => {
  imageProps.length = 0;
});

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

  it('com blurDataURL, next/image usa placeholder="blur" com a miniatura', () => {
    render(
      <ResourcePhoto
        variant="tile"
        photo={{
          src: '/resources/gate-e2/cover.webp',
          alt: 'Gate E2 — acesso ao pátio',
          width: 1600,
          height: 1067,
          blurDataURL: 'data:image/webp;base64,QUJD',
        }}
      />,
    );
    const img = screen.getByRole('img', { name: 'Gate E2 — acesso ao pátio' });
    expect(imageProps.at(-1)).toMatchObject({
      placeholder: 'blur',
      blurDataURL: 'data:image/webp;base64,QUJD',
    });
    expect(img.getAttribute('style')).toContain('background-size: cover');
  });

  it('sem blurDataURL, nenhum placeholder de blur', () => {
    render(
      <ResourcePhoto
        variant="tile"
        photo={{ src: '/resources/gate-e2/cover.webp', alt: 'Gate E2' }}
      />,
    );
    expect(imageProps.at(-1)?.placeholder).toBeUndefined();
    expect(screen.getByRole('img', { name: 'Gate E2' }).getAttribute('style') ?? '').not.toContain(
      'background-size',
    );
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

  it('miniatura do celular (MobileNew.dc.html:19,112): 88px raio 12, ícone de serviço 40px traço 1.3', () => {
    const { container } = render(
      <ResourcePhoto
        variant="thumb"
        photo={{ src: null, alt: 'Catering', serviceIcon: 'CATERING' }}
      />,
    );
    const tile = container.querySelector('[data-service-icon="CATERING"]') as HTMLElement;
    expect(tile.className).toContain('size-[88px]');
    expect(tile.className).toContain('rounded-input-mobile');
    const svg = tile.querySelector('svg')!;
    expect(svg.getAttribute('width')).toBe('40');
    expect(svg.getAttribute('stroke-width')).toBe('1.3');
  });

  it('miniatura sem foto: legenda 11px no placeholder', () => {
    render(
      <ResourcePhoto
        variant="thumb"
        photo={{ src: null, alt: 'Aurora', caption: 'Sala VIP Aurora' }}
      />,
    );
    const slot = document.querySelector('[data-picture-slot]') as HTMLElement;
    expect(slot.className).toContain('text-[11px]');
  });

  it('topo da Nova reserva no celular (MobileNew.dc.html:29): 200px, legenda acima do card sobreposto', () => {
    const { container } = render(
      <ResourcePhoto
        variant="hero"
        photo={{ src: null, alt: 'Aurora', caption: 'Sala VIP Aurora' }}
      />,
    );
    expect((container.firstChild as HTMLElement).className).toContain('h-[200px]');
    const slot = document.querySelector('[data-picture-slot]') as HTMLElement;
    expect(slot.className).toContain('pb-12');
    expect(slot.className).toContain('text-sm');
  });

  it('fundo da Home (Home.dc.html:53, MobileHome.dc.html:39): cobre a faixa, placeholder escuro', () => {
    const { container } = render(
      <ResourcePhoto
        variant="backdrop"
        photo={{ src: null, alt: 'Pátio', caption: 'Terminal E — pátio ao entardecer' }}
      />,
    );
    const frame = container.firstChild as HTMLElement;
    expect(frame).toHaveClass('absolute', 'inset-0');
    expect(frame).not.toHaveClass('relative');
    const slot = document.querySelector('[data-picture-slot]') as HTMLElement;
    expect(slot).toHaveClass('bg-photo-placeholder-dark', 'text-photo-placeholder-dark-text');
    expect(slot).not.toHaveClass('bg-photo-placeholder');
    expect(slot).toHaveClass('text-[13px]', 'md:text-sm', 'px-6', 'text-center');
  });

  it('fundo da Home no celular: legenda no alto, sob o cabeçalho, longe do título (desktop igual)', () => {
    render(
      <ResourcePhoto
        variant="backdrop"
        photo={{ src: null, alt: 'Pátio', caption: 'Terminal E — pátio ao entardecer' }}
      />,
    );
    const slot = document.querySelector('[data-picture-slot]') as HTMLElement;
    // Celular: cabeçalho de 68px (py-3 + 44px) + 16px → a legenda (≈16px) termina perto de 100px;
    // o texto da faixa (fim a 140px de 540px) nunca sobe acima de ~180px, nem a 320px de largura.
    expect(slot).toHaveClass('items-start', 'pt-[84px]', 'justify-center');
    // Desktop: centrado como antes (Home.dc.html:53).
    expect(slot).toHaveClass('md:items-center', 'md:pt-0', 'md:px-0');
  });

  it('fundo da Home com foto: imagem cheia, em prioridade', () => {
    render(
      <ResourcePhoto
        variant="backdrop"
        priority
        photo={{ src: '/terminal/patio.webp', alt: 'Pátio', caption: 'Pátio' }}
      />,
    );
    expect(screen.getByRole('img', { name: 'Pátio' })).toHaveAttribute('sizes', '100vw');
  });

  it('card da Home (Home.dc.html:22, MobileHome.dc.html:18): 4:3, legenda 12px no celular e 13px no desktop', () => {
    render(
      <ResourcePhoto variant="card" photo={{ src: null, alt: 'Gate E1', caption: 'Gate E1' }} />,
    );
    const slot = document.querySelector('[data-picture-slot]') as HTMLElement;
    expect(slot.parentElement).toHaveClass('aspect-[4/3]', 'w-full');
    expect(slot).toHaveClass(
      'p-2.5',
      'text-xs',
      'md:p-3',
      'md:text-[13px]',
      'bg-photo-placeholder',
    );
  });

  it('serviço no card da Home (`.svc`): ícone de 56px traço 1.2 em 4:3', () => {
    render(
      <ResourcePhoto
        variant="card"
        photo={{ src: null, alt: 'Catering', serviceIcon: 'CATERING' }}
      />,
    );
    const frame = document.querySelector('[data-service-icon="CATERING"]') as HTMLElement;
    expect(frame).toHaveClass('aspect-[4/3]', 'bg-tint', 'text-navy');
    expect(frame.querySelector('svg')).toHaveAttribute('width', '56');
    expect(frame.querySelector('svg')).toHaveAttribute('stroke-width', '1.2');
  });

  it('peça do mosaico (`.ph`, ResourceGallery.dc.html:16): enche a célula, 13px, respiro 8px', () => {
    render(
      <ResourcePhoto
        variant="tile"
        photo={{ src: null, alt: 'A — foto 1 de 3', caption: 'A — foto 1 de 3' }}
      />,
    );
    const slot = document.querySelector('[data-picture-slot]') as HTMLElement;
    expect(slot.parentElement).toHaveClass('size-full');
    expect(slot).toHaveClass('bg-photo-placeholder', 'p-2', 'text-[13px]', 'text-center');
  });

  it('slide do carrossel (`.cs`, MobileResource.dc.html:18): 14px, respiro 16px, encaixe no início', () => {
    render(
      <ResourcePhoto
        variant="slide"
        photo={{ src: null, alt: 'A — foto 1 de 3', caption: 'A — foto 1 de 3' }}
      />,
    );
    const slot = document.querySelector('[data-picture-slot]') as HTMLElement;
    expect(slot.parentElement).toHaveClass('h-full', 'shrink-0', 'basis-full', 'snap-start');
    expect(slot).toHaveClass('bg-photo-placeholder', 'p-4', 'text-[14px]');
  });

  it('lightbox (`.lbph`, ResourceGallery.dc.html:17): placeholder escuro e foto inteira (contain)', () => {
    const { rerender } = render(
      <ResourcePhoto
        variant="lightbox"
        photo={{ src: null, alt: 'A — foto 2 de 3', caption: 'A — foto 2 de 3' }}
      />,
    );
    const slot = document.querySelector('[data-picture-slot]') as HTMLElement;
    expect(slot).toHaveClass(
      'bg-lightbox-placeholder',
      'text-photo-placeholder-dark-text',
      'text-[15px]',
    );
    rerender(
      <ResourcePhoto variant="lightbox" photo={{ src: '/a/2.webp', alt: 'A — foto 2 de 3' }} />,
    );
    expect(screen.getByRole('img', { name: 'A — foto 2 de 3' })).toHaveClass('object-contain');
  });
});
