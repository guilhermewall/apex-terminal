import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { ResourcePhotoData } from '@/components/reservations/resource-photo';
import { Lightbox } from './lightbox';

const photos: ResourcePhotoData[] = Array.from({ length: 3 }, (_, i) => ({
  src: null,
  alt: `Gate E1 — foto ${i + 1} de 3`,
  caption: `Gate E1 — foto ${i + 1} de 3`,
}));

function Harness({ start = 0 }: { start?: number }) {
  const [index, setIndex] = useState<number | null>(start);
  return (
    <>
      <button type="button" onClick={() => setIndex(0)}>
        abrir
      </button>
      <Lightbox photos={photos} label="Fotos de Gate E1" index={index} onIndexChange={setIndex} />
    </>
  );
}

const counter = () => screen.getByText(/^\d+ \/ 3$/);

describe('Lightbox', () => {
  it('diálogo escuro com o nome "Fotos de …", o contador "{i} / {n}" e a foto pedida', () => {
    render(<Harness start={1} />);
    const dialog = screen.getByRole('dialog', { name: 'Fotos de Gate E1' });
    expect(dialog).toHaveClass('bg-lightbox', 'text-white');
    expect(counter()).toHaveTextContent('2 / 3');
    expect(counter()).toHaveAttribute('aria-live', 'polite');
    const track = dialog.querySelector('[data-lightbox-track]') as HTMLElement;
    expect(track.style.transform).toBe('translateX(-100%)');
  });

  it('"Próxima foto" e "Foto anterior" circulam', async () => {
    const user = userEvent.setup();
    render(<Harness start={2} />);
    await user.click(screen.getByRole('button', { name: 'Próxima foto' }));
    expect(counter()).toHaveTextContent('1 / 3');
    await user.click(screen.getByRole('button', { name: 'Foto anterior' }));
    expect(counter()).toHaveTextContent('3 / 3');
    await user.click(screen.getByRole('button', { name: 'Foto anterior' }));
    expect(counter()).toHaveTextContent('2 / 3');
  });

  it('as setas do teclado também navegam', async () => {
    const user = userEvent.setup();
    render(<Harness start={0} />);
    await user.keyboard('{ArrowRight}');
    expect(counter()).toHaveTextContent('2 / 3');
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(counter()).toHaveTextContent('3 / 3');
  });

  it('só a foto atual fica visível para leitores de tela', () => {
    render(<Harness start={1} />);
    const slides = document.querySelectorAll('[data-lightbox-slide]');
    expect(slides).toHaveLength(3);
    expect(slides[0]).toHaveAttribute('aria-hidden', 'true');
    expect(slides[1]).not.toHaveAttribute('aria-hidden');
  });

  it('Esc e "Fechar fotos" fecham', async () => {
    const user = userEvent.setup();
    render(<Harness start={0} />);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'abrir' }));
    await user.click(screen.getByRole('button', { name: 'Fechar fotos' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a trilha anima (transform .3s ease) e para com prefers-reduced-motion', () => {
    render(<Harness />);
    const track = document.querySelector('[data-lightbox-track]') as HTMLElement;
    expect(track).toHaveClass(
      'transition-transform',
      'duration-300',
      'ease-[ease]',
      'motion-reduce:transition-none',
    );
  });

  it('crédito da foto atual, "Foto: {autor} / Unsplash", com link; placeholder sem crédito', async () => {
    const user = userEvent.setup();
    const credited: ResourcePhotoData[] = [
      {
        src: '/resources/gate-e1/cover.webp',
        alt: 'Gate E1 — sala de embarque',
        credit: { author: 'Ikaia Pal', url: 'https://unsplash.com/photos/a' },
      },
      { src: null, alt: 'Gate E1 — foto 2 de 2', caption: 'Gate E1 — foto 2 de 2' },
    ];
    function Credited() {
      const [index, setIndex] = useState<number | null>(0);
      return (
        <Lightbox
          photos={credited}
          label="Fotos de Gate E1"
          index={index}
          onIndexChange={setIndex}
        />
      );
    }
    render(<Credited />);
    expect(
      screen.getByRole('link', { name: 'Foto: Ikaia Pal / Unsplash (abre em nova aba)' }),
    ).toHaveAttribute('href', 'https://unsplash.com/photos/a');
    await user.click(screen.getByRole('button', { name: 'Próxima foto' }));
    expect(screen.queryByText(/Foto:/)).toBeNull();
  });
});
