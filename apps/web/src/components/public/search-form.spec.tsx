import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicSearch } from '@/lib/public/search';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

import { SearchForm } from './search-form';

const SEARCH: PublicSearch = { type: 'ALL', date: '2026-12-17', period: 'any', people: 2 };
const TODAY = '2026-12-17';

const hidden = (form: HTMLElement) =>
  form.querySelector('input[type="hidden"][name="pessoas"]') as HTMLInputElement;

beforeEach(() => push.mockClear());

describe('SearchForm', () => {
  it('é um GET para a Home com tipo, data, período e pessoas (funciona sem JavaScript)', () => {
    render(<SearchForm layout="desktop" search={SEARCH} today={TODAY} />);
    const form = screen.getByRole('search', { name: 'Ver disponibilidade' });
    expect(form.tagName).toBe('FORM');
    expect(form).toHaveAttribute('method', 'get');
    // A âncora leva aos resultados, como o "Ver disponibilidade" do protótipo (#disponiveis).
    expect(form).toHaveAttribute('action', '/#recursos');
    expect(screen.getByLabelText('Tipo de recurso')).toHaveAttribute('name', 'tipo');
    expect(screen.getByLabelText('Data')).toHaveAttribute('name', 'data');
    expect(screen.getByLabelText('Data')).toHaveAttribute('min', TODAY);
    expect(screen.getByLabelText(/Horário/)).toHaveAttribute('name', 'periodo');
    expect(hidden(form)).toHaveValue('2');
    expect(screen.getByRole('button', { name: 'Ver disponibilidade' })).toHaveAttribute(
      'type',
      'submit',
    );
  });

  it('desktop: opções literais do Home.dc.html', () => {
    render(<SearchForm layout="desktop" search={SEARCH} today={TODAY} />);
    const type = screen.getByLabelText('Tipo de recurso');
    expect(
      within(type)
        .getAllByRole('option')
        .map((o) => [o.getAttribute('value'), o.textContent]),
    ).toEqual([
      ['ALL', 'Todos os recursos'],
      ['VIP', 'Sala VIP'],
      ['GATE', 'Gate'],
      ['HANGAR', 'Hangar'],
      ['SERV', 'Serviços de solo'],
    ]);
    const period = screen.getByLabelText(/Horário/);
    expect(
      within(period)
        .getAllByRole('option')
        .map((o) => [o.getAttribute('value'), o.textContent]),
    ).toEqual([
      ['any', 'Qualquer horário'],
      ['morning', 'Manhã, 6h às 12h'],
      ['afternoon', 'Tarde, 12h às 18h'],
      ['night', 'Noite, 18h às 24h'],
    ]);
    expect(screen.getByText('(opcional)')).toBeInTheDocument();
  });

  it('celular: períodos curtos do MobileHome.dc.html', () => {
    render(<SearchForm layout="mobile" search={SEARCH} today={TODAY} />);
    const period = screen.getByLabelText(/Horário/);
    expect(
      within(period)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Qualquer', 'Manhã', 'Tarde', 'Noite']);
  });

  it('começa com os valores da busca', () => {
    render(
      <SearchForm
        layout="desktop"
        search={{ type: 'GATE', date: '2026-12-19', period: 'night', people: 7 }}
        today={TODAY}
      />,
    );
    expect(screen.getByLabelText('Tipo de recurso')).toHaveValue('GATE');
    expect(screen.getByLabelText('Data')).toHaveValue('2026-12-19');
    expect(screen.getByLabelText(/Horário/)).toHaveValue('night');
    expect(screen.getByRole('group', { name: 'Pessoas' })).toHaveTextContent('7');
  });

  it.each(['desktop', 'mobile'] as const)(
    '%s: o stepper atualiza o campo oculto pessoas, entre 1 e 30',
    (layout) => {
      render(<SearchForm layout={layout} search={{ ...SEARCH, people: 29 }} today={TODAY} />);
      const form = screen.getByRole('search');
      fireEvent.click(screen.getByRole('button', { name: 'Mais uma pessoa' }));
      expect(hidden(form)).toHaveValue('30');
      expect(screen.getByRole('button', { name: 'Mais uma pessoa' })).toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: 'Menos uma pessoa' }));
      expect(hidden(form)).toHaveValue('29');
    },
  );

  it('com JavaScript, o envio navega pelo App Router até os resultados', () => {
    render(<SearchForm layout="desktop" search={SEARCH} today={TODAY} />);
    fireEvent.change(screen.getByLabelText('Tipo de recurso'), { target: { value: 'VIP' } });
    fireEvent.change(screen.getByLabelText(/Horário/), { target: { value: 'morning' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mais uma pessoa' }));
    fireEvent.submit(screen.getByRole('search'));
    expect(push).toHaveBeenCalledWith(
      '/?tipo=VIP&data=2026-12-17&periodo=morning&pessoas=3#recursos',
    );
  });
});
