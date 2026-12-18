import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
let search = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => search,
}));

import { DayNav } from './day-nav';

const RES = '0b6f2a8e-1d3c-4e5f-8a9b-0c1d2e3f4a5b';
const SLOT = '7d0c1f7e-4c2a-4b8e-9a51-2f0d3c4b5a61';

beforeEach(() => {
  replace.mockReset();
  search = new URLSearchParams();
});

describe('DayNav (AdminSlots.dc.html:66-71)', () => {
  it('setas para o dia anterior e o próximo; o campo "Dia" mostra o dia do mapa', () => {
    render(
      <DayNav
        date="2026-12-17"
        selection={{ kind: 'slot', slotId: SLOT }}
        focusResourceId={null}
      />,
    );
    expect(screen.getByRole('link', { name: 'Dia anterior' })).toHaveAttribute(
      'href',
      '/admin/slots?date=2026-12-16',
    );
    expect(screen.getByRole('link', { name: 'Próximo dia' })).toHaveAttribute(
      'href',
      '/admin/slots?date=2026-12-18',
    );
    expect(screen.getByLabelText('Dia')).toHaveValue('2026-12-17');
  });

  it('trocar o dia larga o slot (ele é de outro dia) e mantém o novo slot e o foco', () => {
    render(
      <DayNav
        date="2026-12-17"
        selection={{ kind: 'new', resourceId: RES, start: '15:00', end: '16:00' }}
        focusResourceId={RES}
      />,
    );
    expect(screen.getByRole('link', { name: 'Próximo dia' })).toHaveAttribute(
      'href',
      `/admin/slots?date=2026-12-18&resource=${RES}&start=15:00&end=16:00`,
    );
    fireEvent.change(screen.getByLabelText('Dia'), { target: { value: '2026-12-24' } });
    expect(replace).toHaveBeenCalledWith(
      `/admin/slots?date=2026-12-24&resource=${RES}&start=15:00&end=16:00`,
      { scroll: false },
    );
  });

  it('o chip em foco (sem seleção) segue para o outro dia', () => {
    render(<DayNav date="2026-12-17" selection={{ kind: 'none' }} focusResourceId={RES} />);
    expect(screen.getByRole('link', { name: 'Dia anterior' })).toHaveAttribute(
      'href',
      `/admin/slots?date=2026-12-16&resource=${RES}`,
    );
  });

  it('limpar o campo volta para hoje (sem data na URL)', () => {
    render(<DayNav date="2026-12-24" selection={{ kind: 'none' }} focusResourceId={null} />);
    fireEvent.change(screen.getByLabelText('Dia'), { target: { value: '' } });
    expect(replace).toHaveBeenCalledWith('/admin/slots', { scroll: false });
  });

  it('o horário editado no formulário (só na URL) segue para o outro dia', () => {
    search = new URLSearchParams({
      date: '2026-12-17',
      resource: RES,
      start: '18:00',
      end: '19:30',
    });
    render(
      <DayNav
        date="2026-12-17"
        selection={{ kind: 'new', resourceId: RES, start: '15:00', end: '16:00' }}
        focusResourceId={RES}
      />,
    );
    expect(screen.getByRole('link', { name: 'Próximo dia' })).toHaveAttribute(
      'href',
      `/admin/slots?date=2026-12-18&resource=${RES}&start=18:00&end=19:30`,
    );
  });

  it('sem seleção, mas com o horário sugerido editado: o novo slot segue', () => {
    search = new URLSearchParams({
      date: '2026-12-17',
      resource: RES,
      start: '18:00',
      end: '19:00',
    });
    render(<DayNav date="2026-12-17" selection={{ kind: 'none' }} focusResourceId={null} />);
    expect(screen.getByRole('link', { name: 'Dia anterior' })).toHaveAttribute(
      'href',
      `/admin/slots?date=2026-12-16&resource=${RES}&start=18:00&end=19:00`,
    );
  });

  it('horário inválido na URL ao vivo (fim antes do início): nada de novo slot velho', () => {
    search = new URLSearchParams({
      date: '2026-12-17',
      resource: RES,
      start: '19:00',
      end: '18:00',
    });
    render(
      <DayNav
        date="2026-12-17"
        selection={{ kind: 'new', resourceId: RES, start: '15:00', end: '16:00' }}
        focusResourceId={RES}
      />,
    );
    expect(screen.getByRole('link', { name: 'Próximo dia' })).toHaveAttribute(
      'href',
      `/admin/slots?date=2026-12-18&resource=${RES}`,
    );
  });

  it('com um slot selecionado, a URL manda (nada de novo slot)', () => {
    search = new URLSearchParams({ date: '2026-12-17', slot: SLOT });
    render(
      <DayNav
        date="2026-12-17"
        selection={{ kind: 'slot', slotId: SLOT }}
        focusResourceId={null}
      />,
    );
    expect(screen.getByRole('link', { name: 'Próximo dia' })).toHaveAttribute(
      'href',
      '/admin/slots?date=2026-12-18',
    );
  });
});
