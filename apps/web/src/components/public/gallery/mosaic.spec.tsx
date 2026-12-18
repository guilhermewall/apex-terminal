import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { ResourcePhotoData } from '@/components/reservations/resource-photo';
import { Mosaic } from './mosaic';

const photos = (n: number, name = 'Sala VIP Aurora'): ResourcePhotoData[] =>
  Array.from({ length: n }, (_, i) => ({
    src: null,
    alt: `${name} — foto ${i + 1} de ${n}`,
    caption: `${name} — foto ${i + 1} de ${n}`,
  }));

const tiles = () => screen.getAllByRole('button', { name: /^Ampliar/ });

describe('Mosaico', () => {
  it('8 fotos: mostra 5 (1 grande e 4 pequenas) e "Ver todas as 8 fotos"', () => {
    render(<Mosaic photos={photos(8)} label="Fotos da Sala VIP Aurora" />);
    expect(tiles()).toHaveLength(5);
    expect(tiles()[0]).toHaveClass('col-span-2', 'row-span-2');
    expect(tiles()[1]).toHaveClass('col-span-1', 'row-span-1');
    expect(screen.getByRole('button', { name: 'Ver todas as 8 fotos' })).toBeInTheDocument();
  });

  it('5 fotos ou menos: sem "Ver todas"; serviço com 2 fotos mostra as 2', () => {
    render(<Mosaic photos={photos(2, 'Handling')} label="Fotos de Handling" />);
    expect(tiles()).toHaveLength(2);
    expect(tiles()[1]).toHaveClass('col-span-2', 'row-span-2');
    expect(screen.queryByRole('button', { name: /Ver todas/ })).toBeNull();
  });

  it('cada foto tem o texto alternativo "{nome} — foto {i} de {n}"', () => {
    render(<Mosaic photos={photos(3)} label="Fotos da Sala VIP Aurora" />);
    expect(tiles().map((tile) => tile.getAttribute('aria-label'))).toEqual([
      'Ampliar Sala VIP Aurora — foto 1 de 3',
      'Ampliar Sala VIP Aurora — foto 2 de 3',
      'Ampliar Sala VIP Aurora — foto 3 de 3',
    ]);
  });

  it('a grade do protótipo: 4 colunas, 2 linhas de 190px, gap 8, raio 14', () => {
    const { container } = render(<Mosaic photos={photos(5)} label="x" />);
    expect(container.firstElementChild).toHaveClass(
      'grid',
      'grid-cols-4',
      'grid-rows-[repeat(2,190px)]',
      'gap-2',
      'rounded-mosaic',
    );
  });

  it('abre o lightbox na foto clicada; Esc fecha e o foco volta para ela', async () => {
    const user = userEvent.setup();
    render(<Mosaic photos={photos(8)} label="Fotos da Sala VIP Aurora" />);
    const third = tiles()[2]!;
    await user.click(third);
    const dialog = screen.getByRole('dialog', { name: 'Fotos da Sala VIP Aurora' });
    expect(within(dialog).getByText('3 / 8')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(third).toHaveFocus());
  });

  it('só a primeira foto é pré-carregada (priority)', () => {
    render(
      <Mosaic
        photos={[
          { src: '/a/1.webp', alt: 'A — foto 1 de 2' },
          { src: '/a/2.webp', alt: 'A — foto 2 de 2' },
        ]}
        label="x"
      />,
    );
    // next/image com priority não leva loading="lazy" (e entra no preload do <head>).
    expect(screen.getByRole('img', { name: 'A — foto 1 de 2' })).not.toHaveAttribute('loading');
    expect(screen.getByRole('img', { name: 'A — foto 2 de 2' })).toHaveAttribute('loading', 'lazy');
  });

  it('"Ver todas as N fotos" abre na primeira', async () => {
    const user = userEvent.setup();
    render(<Mosaic photos={photos(8)} label="Fotos da Sala VIP Aurora" />);
    const all = screen.getByRole('button', { name: 'Ver todas as 8 fotos' });
    await user.click(all);
    expect(screen.getByText('1 / 8')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fechar fotos' }));
    await waitFor(() => expect(all).toHaveFocus());
  });
});
