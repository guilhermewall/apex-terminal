import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PanelHeader, PanelModel } from '@/lib/admin/panel';
import { FreePanel } from './free-panel';
import { Panel } from './panel';
import { PendingPanel } from './pending-panel';
import { ReservationPanel } from './reservation-panel';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const header = (over: Partial<PanelHeader> = {}): PanelHeader => ({
  label: 'Pendente',
  tone: 'pending',
  resourceName: 'Sala VIP Aurora',
  start: '15:00',
  end: '16:00',
  newSlotHref: '/admin/slots?date=2026-12-17&resource=a&start=16:00&end=17:00',
  ...over,
});

const FREE: Extract<PanelModel, { kind: 'free' }> = {
  kind: 'free',
  slotId: 's15',
  header: header({ label: 'Slot livre', tone: 'free', resourceName: 'Hangar 3', start: '14:00' }),
  capacity: '1 aeronave, até Global 7500',
  day: 'Qui, 17 dez',
  createdBy: 'Paulo Reis, 10 dez às 09:12',
  createReservationHref: '/reservations/new?slotId=s15',
};

const PENDING: Extract<PanelModel, { kind: 'pending' }> = {
  kind: 'pending',
  slotId: 's3',
  header: header(),
  title: '3 pedidos para este horário',
  requests: [
    {
      id: 'q1',
      name: 'Otávio Mendes',
      pax: '4 pessoas',
      code: 'APX-5K1M',
      requestedAt: '16 dez, 18:02',
    },
    {
      id: 'q2',
      name: 'Carla Hirata',
      pax: 'Aeronave PR-CHR',
      code: 'APX-2L4W',
      requestedAt: '16 dez, 17:30',
    },
    { id: 'q3', name: 'Ana Serviço', pax: null, code: 'APX-0000', requestedAt: '17 dez, 08:15' },
  ],
};

const summary = {
  id: 'r8',
  code: 'APX-9F1A',
  passengerName: 'Beatriz Nogueira',
  pax: '3 pessoas',
  href: '/reservations/r8',
};

const RESERVATION: Extract<PanelModel, { kind: 'reservation' }> = {
  kind: 'reservation',
  slotId: 's8',
  header: header({ label: 'Confirmada', tone: 'confirmed', resourceName: 'Gate E2' }),
  reservation: summary,
  quickAction: 'check-in',
};

const NEW: Extract<PanelModel, { kind: 'new' }> = {
  kind: 'new',
  date: '2026-12-17',
  resourceId: 'h3',
  resourceName: 'Hangar 3',
  start: '15:00',
  end: '17:00',
  resources: [
    { id: 'a', name: 'Sala VIP Aurora' },
    { id: 'h3', name: 'Hangar 3' },
  ],
};

describe('Panel (card do desktop)', () => {
  it('cabeçalho do slot: selo, recurso como título focável, horário grande e "Novo slot"', () => {
    render(<Panel model={PENDING} variant="aside" />);
    const title = screen.getByRole('heading', { level: 2, name: 'Sala VIP Aurora' });
    expect(title).toHaveAttribute('id', 'panel-heading');
    expect(title).toHaveAttribute('tabindex', '-1');
    // foco programático (R10): sem o anel padrão do navegador num título que não é controle
    expect(title).toHaveClass('outline-none');
    expect(screen.getByText('Pendente')).toBeInTheDocument();
    expect(screen.getByText('15:00')).toBeInTheDocument();
    expect(screen.getByText('16:00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Novo slot' })).toBeInTheDocument();
  });

  it('livre: capacidade, data, criador, "Criar reserva neste horário" e "Remover slot" ainda desligado', () => {
    render(<Panel model={FREE} variant="aside" />);
    expect(screen.getByText('Slot livre')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Hangar 3' })).toBeInTheDocument();
    const terms = screen.getAllByRole('term').map((t) => t.textContent);
    expect(terms).toEqual(['Capacidade', 'Data', 'Criado por']);
    expect(screen.getByText('1 aeronave, até Global 7500')).toBeInTheDocument();
    expect(screen.getByText('Qui, 17 dez')).toBeInTheDocument();
    expect(screen.getByText('Paulo Reis, 10 dez às 09:12')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Criar reserva neste horário' })).toHaveAttribute(
      'href',
      '/reservations/new?slotId=s15',
    );
    expect(screen.getByRole('button', { name: 'Remover slot' })).toBeDisabled();
  });

  it('livre: a Tarefa 8 entrega o botão de remover por prop', () => {
    render(
      <FreePanel model={FREE} variant="aside" removeAction={<button>Remover de verdade</button>} />,
    );
    expect(screen.getByRole('button', { name: 'Remover de verdade' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Remover slot' })).toBeNull();
  });

  it('pendente: título, a regra, e um pedido por linha com pessoas, hora do pedido e código', () => {
    render(<Panel model={PENDING} variant="aside" />);
    expect(
      screen.getByRole('heading', { level: 3, name: '3 pedidos para este horário' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Cada slot aceita uma reserva confirmada: confirmar um pedido recusa os outros por conflito.',
      ),
    ).toBeInTheDocument();
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('Otávio Mendes');
    expect(within(items[0]!).getByText('4 pessoas, pedido em 16 dez, 18:02')).toBeInTheDocument();
    expect(within(items[0]!).getByText('APX-5K1M')).toBeInTheDocument();
    expect(
      within(items[1]!).getByText('Aeronave PR-CHR, pedido em 16 dez, 17:30'),
    ).toBeInTheDocument();
    expect(within(items[2]!).getByText('Pedido em 17 dez, 08:15')).toBeInTheDocument();
    const confirm = within(items[0]!).getByRole('button', {
      name: 'Confirmar pedido de Otávio Mendes, APX-5K1M',
    });
    expect(confirm).toHaveTextContent('Confirmar');
    expect(confirm).toBeDisabled();
  });

  it('pendente: a Tarefa 8 entrega o Confirmar por prop', () => {
    render(
      <PendingPanel
        model={PENDING}
        variant="aside"
        renderConfirm={(q) => <button>Confirmar {q.code}</button>}
      />,
    );
    expect(screen.getByRole('button', { name: 'Confirmar APX-5K1M' })).toBeEnabled();
  });

  it('pendente sem pedidos: só o título, sem lista vazia', () => {
    render(
      <Panel
        model={{ ...PENDING, title: 'Nenhum pedido pendente neste horário', requests: [] }}
        variant="aside"
      />,
    );
    expect(
      screen.getByRole('heading', { level: 3, name: 'Nenhum pedido pendente neste horário' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('confirmada: resumo, "Fazer check-in" (ligado na Tarefa 8) e "Abrir reserva completa"', () => {
    render(<Panel model={RESERVATION} variant="aside" />);
    expect(screen.getByText('Confirmada')).toBeInTheDocument();
    expect(screen.getAllByRole('term').map((t) => t.textContent)).toEqual([
      'Passageiro principal',
      'Pessoas',
      'Código',
    ]);
    expect(screen.getByText('Beatriz Nogueira')).toBeInTheDocument();
    expect(screen.getByText('3 pessoas')).toBeInTheDocument();
    expect(screen.getByText('APX-9F1A')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fazer check-in' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Abrir reserva completa' })).toHaveAttribute(
      'href',
      '/reservations/r8',
    );
  });

  it('check-in feito: "Concluir atendimento"', () => {
    render(
      <Panel
        model={{
          ...RESERVATION,
          header: header({ label: 'Check-in feito', tone: 'checked-in' }),
          quickAction: 'complete',
        }}
        variant="aside"
      />,
    );
    expect(screen.getByRole('button', { name: 'Concluir atendimento' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Fazer check-in' })).toBeNull();
  });

  it('com reserva: a Tarefa 8 entrega a ação rápida por prop', () => {
    render(
      <ReservationPanel model={RESERVATION} variant="aside" quickAction={<button>Agir</button>} />,
    );
    expect(screen.getByRole('button', { name: 'Agir' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Fazer check-in' })).toBeNull();
  });

  it.each([
    ['Concluída', 'completed', 'Atendimento concluído. Esta reserva não aceita mais mudanças.'],
    ['Cancelada', 'cancelled', 'Reserva cancelada. O horário volta a aceitar pedidos.'],
  ] as const)('%s: só leitura, nota cinza, sem ação rápida', (label, tone, note) => {
    render(
      <Panel
        model={{
          kind: 'readOnly',
          slotId: 's1',
          header: header({ label, tone }),
          reservation: summary,
          note,
        }}
        variant="aside"
      />,
    );
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByText(note)).toBeInTheDocument();
    expect(screen.getByText('Beatriz Nogueira')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /check-in|Concluir/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Abrir reserva completa' })).toHaveAttribute(
      'href',
      '/reservations/r8',
    );
  });

  it('dados indisponíveis: aviso de erro com a ação de reler, sem derrubar o cabeçalho', () => {
    render(
      <Panel
        model={{
          kind: 'unavailable',
          slotId: 's3',
          header: header(),
          title: 'Não foi possível carregar os detalhes deste slot.',
          detail: 'Tente de novo em alguns segundos.',
          retryLabel: 'Tentar novamente',
          retryHref: '/admin/slots?date=2026-12-17&slot=s3',
        }}
        variant="aside"
      />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Sala VIP Aurora' })).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível carregar os detalhes deste slot.');
    expect(alert).toHaveTextContent('Tente de novo em alguns segundos.');
    expect(within(alert).getByRole('link', { name: 'Tentar novamente' })).toHaveAttribute(
      'href',
      '/admin/slots?date=2026-12-17&slot=s3',
    );
  });

  it('novo slot: título focável, a frase do protótipo e o recurso, a data e o horário da seleção', () => {
    render(<Panel model={NEW} variant="aside" />);
    const title = screen.getByRole('heading', { level: 2, name: 'Novo slot' });
    expect(title).toHaveAttribute('id', 'panel-heading');
    expect(title).toHaveAttribute('tabindex', '-1');
    expect(title).toHaveClass('outline-none');
    expect(screen.getByText('Recurso e horário vêm do ponto clicado no mapa.')).toBeInTheDocument();
    expect(screen.getByLabelText('Recurso')).toHaveValue('Hangar 3');
    expect(screen.getByLabelText('Data')).toHaveValue('2026-12-17');
    expect(screen.getByLabelText('Início')).toHaveValue('15:00');
    expect(screen.getByLabelText('Fim')).toHaveValue('17:00');
    for (const label of ['Recurso', 'Data', 'Início', 'Fim']) {
      expect(screen.getByLabelText(label)).toHaveAttribute('readonly');
    }
    // Criar chega na Tarefa 8: nada aqui finge funcionar.
    expect(screen.getByRole('button', { name: 'Criar slot' })).toBeDisabled();
  });
});
