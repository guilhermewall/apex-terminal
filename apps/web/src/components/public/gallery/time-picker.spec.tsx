import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { type PickerTime, TimePicker } from './time-picker';

const href = (id: string) => `/reservations/new?slotId=${id}&partySize=2`;
const TIMES: PickerTime[] = [
  { slotId: 's-13', label: '13:00–14:00', start: '13:00', available: false, href: href('s-13') },
  { slotId: 's-15', label: '15:00–16:00', start: '15:00', available: true, href: href('s-15') },
  { slotId: 's-17', label: '17:00–18:00', start: '17:00', available: true, href: href('s-17') },
];

const time = (label: string) => screen.getByRole('button', { name: new RegExp(label) });

describe('TimePicker: horários', () => {
  it('o primeiro livre começa selecionado (aria-pressed) com a nota "Selecionado"', () => {
    render(<TimePicker times={TIMES} audience="staff" />);
    expect(time('15:00–16:00')).toHaveAttribute('aria-pressed', 'true');
    expect(time('15:00–16:00')).toHaveTextContent('Selecionado');
    expect(time('17:00–18:00')).toHaveAttribute('aria-pressed', 'false');
    expect(time('17:00–18:00')).toHaveTextContent('Disponível');
  });

  it('o ocupado fica desabilitado, riscado, com "Já confirmado"', () => {
    render(<TimePicker times={TIMES} audience="staff" />);
    const busy = time('13:00–14:00');
    expect(busy).toBeDisabled();
    expect(busy).toHaveClass('line-through', 'border-dashed');
    expect(busy).toHaveTextContent('Já confirmado');
    expect(busy).toHaveAttribute('aria-pressed', 'false');
  });

  it('o selecionado ganha o anel latão; clicar em outro muda a seleção', async () => {
    const user = userEvent.setup();
    render(<TimePicker times={TIMES} audience="staff" />);
    expect(time('15:00–16:00')).toHaveClass('bg-navy', 'shadow-slot-selected');
    await user.click(time('17:00–18:00'));
    expect(time('17:00–18:00')).toHaveAttribute('aria-pressed', 'true');
    expect(time('15:00–16:00')).toHaveAttribute('aria-pressed', 'false');
    expect(time('15:00–16:00')).toHaveTextContent('Disponível');
  });
});

describe('TimePicker: CTA por sessão', () => {
  it('staff: "Usar {HH:MM}" (desktop) e "Continuar com {HH:MM}" (celular), que seguem a seleção', async () => {
    const user = userEvent.setup();
    render(<TimePicker times={TIMES} audience="staff" />);
    expect(screen.getByRole('link', { name: 'Usar 15:00' })).toHaveAttribute('href', href('s-15'));
    expect(screen.getByRole('link', { name: 'Continuar com 15:00' })).toHaveAttribute(
      'href',
      href('s-15'),
    );
    await user.click(time('17:00–18:00'));
    expect(screen.getByRole('link', { name: 'Usar 17:00' })).toHaveAttribute('href', href('s-17'));
    expect(screen.getByRole('link', { name: 'Continuar com 17:00' })).toHaveAttribute(
      'href',
      href('s-17'),
    );
  });

  it('visitante: "Reservar este horário" com a nota literal das {HH:MM}', async () => {
    const user = userEvent.setup();
    const login = (id: string) => `/login?next=${encodeURIComponent(href(id))}`;
    render(
      <TimePicker times={TIMES.map((t) => ({ ...t, href: login(t.slotId) }))} audience="visitor" />,
    );
    const links = screen.getAllByRole('link', { name: 'Reservar este horário' });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute('href', login('s-15'));
    expect(
      screen.getByText('Você entra com a conta do terminal e volta para a reserva das 15:00.'),
    ).toBeInTheDocument();
    await user.click(time('17:00–18:00'));
    expect(
      screen.getByText('Você entra com a conta do terminal e volta para a reserva das 17:00.'),
    ).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'Reservar este horário' })) {
      expect(link).toHaveAttribute('href', login('s-17'));
    }
  });

  it('VIEWER: vê os horários, sem CTA, com a nota de só leitura', () => {
    render(<TimePicker times={TIMES.map((t) => ({ ...t, href: null }))} audience="viewer" />);
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('Seu acesso é só de leitura.')).toBeInTheDocument();
  });

  it('sem horário livre (todos ocupados): sem CTA e "Sem horários livres neste dia."', () => {
    render(<TimePicker times={TIMES.map((t) => ({ ...t, available: false }))} audience="staff" />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getAllByRole('button').every((b) => b.hasAttribute('disabled'))).toBe(true);
    expect(screen.getByText('Sem horários livres neste dia.')).toBeInTheDocument();
  });

  it('dia sem nenhum horário: só o texto, sem grade nem CTA', () => {
    render(<TimePicker times={[]} audience="visitor" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('Sem horários livres neste dia.')).toBeInTheDocument();
  });

  it('a barra do celular fica fixa no rodapé e só existe abaixo de md', () => {
    render(<TimePicker times={TIMES} audience="staff" />);
    const bar = screen.getByRole('link', { name: 'Continuar com 15:00' }).parentElement!;
    expect(bar).toHaveClass('fixed', 'bottom-0', 'md:hidden');
    const desktop = screen.getByRole('link', { name: 'Usar 15:00' });
    expect(within(bar).queryByText('Usar 15:00')).toBeNull();
    expect(desktop.parentElement).toHaveClass('hidden', 'md:flex');
  });
});
