import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { NextFreeCardData } from '@/lib/public/next-free';
import { Hero } from './hero';

const CARD: NextFreeCardData = {
  href: '/resources/sala-vip-aurora?data=2026-12-17&pessoas=2',
  resourceName: 'Sala VIP Aurora',
  start: '13:00',
  end: '14:00',
  day: 'Qui, 17 dez',
  capacity: 'Até 12 pessoas',
  ariaLabel: 'Próximo horário livre: Sala VIP Aurora, qui, 17 dez, 13:00 às 14:00, até 12 pessoas',
};
const PHOTO = {
  src: null,
  alt: 'Terminal E — pátio ao entardecer, jato executivo no gate',
  caption: 'Terminal E — pátio ao entardecer, jato executivo no gate',
};

describe('Hero', () => {
  it('título e texto do protótipo; a segunda frase só no desktop (MobileHome é curta)', () => {
    render(<Hero header={<header>topo</header>} photo={PHOTO} nextFree={null} />);
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Salas, gates e hangares no horário do seu voo',
      }),
    ).toBeVisible();
    const lead = screen.getByText(/Veja o que está livre no Terminal E sem criar conta\./);
    expect(lead).toHaveTextContent(
      'Veja o que está livre no Terminal E sem criar conta. As reservas são feitas pela equipe do terminal. Fale com a recepção ou com o seu operador para reservar.',
    );
    expect(
      screen.getByText(
        'As reservas são feitas pela equipe do terminal. Fale com a recepção ou com o seu operador para reservar.',
        { exact: false },
      ),
    ).toHaveClass('hidden', 'md:inline');
    expect(screen.getByText('topo')).toBeInTheDocument();
  });

  it('sem arquivo (src null), mostra o placeholder com a legenda do protótipo', () => {
    render(<Hero header={null} photo={PHOTO} nextFree={null} />);
    const slot = document.querySelector('[data-picture-slot]') as HTMLElement;
    expect(slot).toHaveTextContent('Terminal E — pátio ao entardecer, jato executivo no gate');
    expect(slot).toHaveClass('bg-photo-placeholder-dark', 'text-photo-placeholder-dark-text');
  });

  it('sem nextFree, esconde o cartão', () => {
    render(<Hero header={null} photo={PHOTO} nextFree={null} />);
    expect(screen.queryByText('Próximo horário livre')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('com nextFree, o cartão de embarque leva ao recurso (só no desktop, girado −2°)', () => {
    render(<Hero header={null} photo={PHOTO} nextFree={CARD} />);
    const link = screen.getByRole('link', { name: CARD.ariaLabel });
    expect(link).toHaveAttribute('href', CARD.href);
    expect(link).toHaveClass('hidden', 'md:flex', '-rotate-2');
    expect(link).toHaveTextContent('Próximo horário livre');
    expect(link).toHaveTextContent('Sala VIP Aurora');
    expect(link).toHaveTextContent('13:00');
    expect(link).toHaveTextContent('14:00');
    expect(link).toHaveTextContent('Qui, 17 dez');
    expect(link).toHaveTextContent('Até 12 pessoas');
    expect(link.querySelector('[data-ticket-half="head"]')).not.toBeNull();
    expect(link.querySelector('[data-perforation="horizontal"]')).not.toBeNull();
  });

  it('serviço sem capacidade: o canhoto só mostra o dia', () => {
    render(<Hero header={null} photo={PHOTO} nextFree={{ ...CARD, capacity: null }} />);
    const link = screen.getByRole('link');
    expect(link).toHaveTextContent('Qui, 17 dez');
    expect(link).not.toHaveTextContent('pessoas');
  });
});

describe('Hero com a API fora (R5)', () => {
  it('a página passa nextFree null: a faixa aparece sem o cartão', () => {
    render(<Hero header={<header>topo</header>} photo={PHOTO} nextFree={null} />);
    expect(screen.getByRole('heading', { level: 1 })).toBeVisible();
    expect(screen.getByText('topo')).toBeInTheDocument();
    expect(screen.queryByText('Próximo horário livre')).toBeNull();
  });

  it('com foto e crédito: "Foto: {autor} / Unsplash" discreto, só no desktop, com link', () => {
    render(
      <Hero
        header={null}
        nextFree={null}
        photo={{
          src: '/terminal/patio.webp',
          alt: 'Terminal E — pátio ao entardecer',
          credit: { author: 'Chris Leipelt', url: 'https://unsplash.com/photos/x' },
        }}
      />,
    );
    const link = screen.getByRole('link', {
      name: 'Foto: Chris Leipelt / Unsplash (abre em nova aba)',
    });
    expect(link).toHaveAttribute('href', 'https://unsplash.com/photos/x');
    expect(link.closest('p')).toHaveClass('hidden', 'md:block');
  });

  it('sem foto (placeholder), sem crédito', () => {
    render(<Hero header={null} photo={PHOTO} nextFree={null} />);
    expect(screen.queryByText(/Foto:/)).toBeNull();
  });
});
