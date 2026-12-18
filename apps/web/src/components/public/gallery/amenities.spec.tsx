import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Amenities, amenityIcon } from './amenities';

const AURORA = { type: 'VIP_LOUNGE' as const, capacity: 12, capacityLabel: null };

describe('Amenities', () => {
  it('desktop: "Comodidades" e uma lista em 2 colunas com ícone, mais a capacidade', () => {
    render(<Amenities amenities={['Wi-Fi dedicado', 'Bar e café']} resource={AURORA} />);
    const heading = screen.getByRole('heading', { level: 2, name: 'Comodidades' });
    const block = heading.parentElement!;
    expect(block).toHaveClass('hidden', 'md:flex');
    const list = within(block).getByRole('list');
    expect(list).toHaveClass('grid', 'grid-cols-2', 'gap-x-6', 'gap-y-3', 'text-[15px]');
    const items = within(list).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual([
      'Wi-Fi dedicado',
      'Bar e café',
      'Até 12 pessoas',
    ]);
    for (const li of items) {
      expect(li.querySelector('svg')).toHaveAttribute('stroke-width', '1.7');
    }
  });

  it('celular: chips tint sem a capacidade (ela já está no chip do título)', () => {
    render(<Amenities amenities={['Wi-Fi dedicado', 'Bar e café']} resource={AURORA} />);
    const chips = screen.getByRole('list', { name: 'Comodidades' });
    expect(chips).toHaveClass('flex', 'flex-wrap', 'gap-2', 'text-[13px]', 'md:hidden');
    const items = within(chips).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual(['Wi-Fi dedicado', 'Bar e café']);
    expect(items[0]).toHaveClass('rounded-chip', 'bg-tint', 'text-navy', 'px-3', 'py-[7px]');
  });

  it('serviço sem comodidades: nada', () => {
    const { container } = render(
      <Amenities amenities={[]} resource={{ type: 'FUEL', capacity: null, capacityLabel: null }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('ícone pelo texto, como no protótipo; sem correspondência, um ícone neutro', () => {
    expect(amenityIcon('Wi-Fi dedicado')).toBe('wifi');
    expect(amenityIcon('Café e petiscos')).toBe('cup');
    expect(amenityIcon('Restaurante')).toBe('cup');
    expect(amenityIcon('Sala de reunião')).toBe('screen');
    expect(amenityIcon('Banheiro com chuveiro')).toBe('house');
    expect(amenityIcon('Carro até a aeronave')).toBe('car');
    expect(amenityIcon('Embarque direto ao pátio')).toBe('car');
    expect(amenityIcon('Vigilância 24h')).toBe('check');
  });
});
