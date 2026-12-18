import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ResourcePhotoData } from '@/components/reservations/resource-photo';
import { Carousel } from './carousel';

const photos = (n: number): ResourcePhotoData[] =>
  Array.from({ length: n }, (_, i) => ({
    src: null,
    alt: `Sala VIP Aurora — foto ${i + 1} de ${n}`,
    caption: `Sala VIP Aurora — foto ${i + 1} de ${n}`,
  }));

const scrollTo = (el: HTMLElement, page: number, width = 390) => {
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(el, 'scrollLeft', { configurable: true, value: page * width });
  fireEvent.scroll(el);
};
const dots = () => [...document.querySelectorAll('[data-carousel-dot]')] as HTMLElement[];

describe('Carrossel do celular', () => {
  it('uma faixa com scroll-snap de 300px, com nome, focável, e um slide por foto', () => {
    render(<Carousel photos={photos(3)} label="Fotos da Sala VIP Aurora" backHref="/" />);
    const track = screen.getByRole('region', { name: 'Fotos da Sala VIP Aurora' });
    expect(track).toHaveClass('flex', 'h-[300px]', 'snap-x', 'snap-mandatory', 'overflow-x-auto');
    expect(track).toHaveAttribute('tabindex', '0');
    expect(track.querySelectorAll('[data-picture-slot]')).toHaveLength(3);
  });

  it('contador "{i} / {n}" acompanha a rolagem', () => {
    render(<Carousel photos={photos(3)} label="x" backHref="/" />);
    expect(screen.getByText('1 / 3')).toHaveAttribute('aria-live', 'polite');
    scrollTo(screen.getByRole('region'), 2);
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
  });

  it('no máximo 5 pontos, o ativo alongado (18px) e os outros 7px', () => {
    render(<Carousel photos={photos(8)} label="x" backHref="/" />);
    expect(dots()).toHaveLength(5);
    expect(dots()[0]).toHaveClass('w-[18px]');
    expect(dots()[1]).toHaveClass('w-[7px]', 'opacity-60');
    scrollTo(screen.getByRole('region'), 6);
    expect(screen.getByText('7 / 8')).toBeInTheDocument();
    expect(dots().filter((d) => d.className.includes('w-[18px]'))).toHaveLength(1);
    expect(dots()[3]).toHaveClass('w-[18px]');
  });

  it('menos de 5 fotos: um ponto por foto; os pontos são decorativos', () => {
    render(<Carousel photos={photos(2)} label="x" backHref="/" />);
    expect(dots()).toHaveLength(2);
    expect(dots()[0]!.parentElement).toHaveAttribute('aria-hidden', 'true');
  });

  it('não pré-carrega a primeira foto (quem faz isso é o mosaico, uma vez só)', () => {
    render(
      <Carousel photos={[{ src: '/a/1.webp', alt: 'A — foto 1 de 1' }]} label="x" backHref="/" />,
    );
    // Sem priority, next/image marca loading="lazy".
    expect(screen.getByRole('img', { name: 'A — foto 1 de 1' })).toHaveAttribute('loading', 'lazy');
  });

  it('"Voltar" leva para a busca de origem', () => {
    render(
      <Carousel photos={photos(2)} label="x" backHref="/?data=2026-12-18&pessoas=2#recursos" />,
    );
    expect(screen.getByRole('link', { name: 'Voltar' })).toHaveAttribute(
      'href',
      '/?data=2026-12-18&pessoas=2#recursos',
    );
  });
});
