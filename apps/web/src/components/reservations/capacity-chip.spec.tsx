import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CapacityChip } from './capacity-chip';

describe('CapacityChip', () => {
  it('sala e gate: "Até N pessoas"', () => {
    render(<CapacityChip capacity={{ capacity: 12, capacityLabel: null }} />);
    expect(screen.getByText('Até 12 pessoas')).toBeInTheDocument();
  });

  it('hangar: o rótulo do recurso, "1 aeronave"', () => {
    render(<CapacityChip capacity={{ capacity: null, capacityLabel: '1 aeronave' }} />);
    expect(screen.getByText('1 aeronave')).toBeInTheDocument();
  });

  it('serviço (sem capacidade): não renderiza nada', () => {
    const { container } = render(
      <CapacityChip capacity={{ capacity: null, capacityLabel: null }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
