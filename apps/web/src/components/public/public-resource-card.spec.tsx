import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SessionUser } from '@/lib/auth/session';
import type { PublicResourceCard as CardData } from '@/lib/public/availability';
import { MobileServiceRow, PublicResourceCard } from './public-resource-card';

const aurora = (over: Partial<CardData> = {}): CardData => ({
  resource: {
    id: 'r-aurora',
    slug: 'sala-vip-aurora',
    name: 'Sala VIP Aurora',
    type: 'VIP_LOUNGE',
    capacity: 12,
    capacityLabel: null,
    location: 'Terminal E, piso 2',
    description: '',
    amenities: [],
    coverImage: '/x.webp',
    gallery: [],
  },
  photo: { src: null, alt: 'Foto de Sala VIP Aurora', caption: 'Sala VIP Aurora' },
  overCapacity: false,
  times: [
    { slotId: 's-13', time: '13:00' },
    { slotId: 's-15', time: '15:00' },
  ],
  nextDay: null,
  ...over,
});
const fuel = (over: Partial<CardData> = {}): CardData => ({
  resource: {
    ...aurora().resource,
    id: 'r-fuel',
    slug: 'abastecimento-jet-a1',
    name: 'Abastecimento Jet A-1',
    type: 'FUEL',
    capacity: null,
    location: 'Caminhão no pátio',
  },
  photo: { src: null, alt: 'Abastecimento Jet A-1', serviceIcon: 'FUEL' },
  overCapacity: false,
  times: ['15:30', '16:00', '17:00', '18:00', '19:00'].map((time, i) => ({
    slotId: `f-${i}`,
    time,
  })),
  nextDay: null,
  ...over,
});

const AGENT: SessionUser = { userId: 'u1', role: 'AGENT', name: 'Marina' };
const VIEWER: SessionUser = { userId: 'u2', role: 'VIEWER', name: 'Lia' };
const base = {
  date: '2026-12-17' as const,
  today: '2026-12-17' as const,
  period: 'any' as const,
  people: 2,
};

describe.each(['desktop', 'mobile'] as const)('PublicResourceCard (%s)', (layout) => {
  it('nome leva à galeria com o dia e as pessoas; o link cobre o card (foto inclusa)', () => {
    render(<PublicResourceCard layout={layout} card={aurora()} user={null} {...base} />);
    const name = screen.getByRole('link', { name: 'Sala VIP Aurora' });
    expect(name).toHaveAttribute('href', '/resources/sala-vip-aurora?data=2026-12-17&pessoas=2');
    // Link esticado: o pseudo-elemento cobre a foto e o card inteiro, como o `<a class="rc">`.
    expect(name).toHaveClass('after:absolute', 'after:inset-0');
    expect(screen.getByText('Terminal E, piso 2')).toBeInTheDocument();
    expect(document.querySelector('[data-picture-slot]')).toHaveTextContent('Sala VIP Aurora');
  });

  it('cada horário é um link para o destino de reserva (visitante: login com next)', () => {
    render(<PublicResourceCard layout={layout} card={aurora()} user={null} {...base} />);
    const time = screen.getByRole('link', { name: 'Reservar Sala VIP Aurora às 13:00' });
    expect(time).toHaveTextContent('13:00');
    expect(time).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent('/reservations/new?slotId=s-13&partySize=2')}`,
    );
  });

  it('AGENT vai direto à Nova reserva', () => {
    render(<PublicResourceCard layout={layout} card={aurora()} user={AGENT} {...base} />);
    expect(screen.getByRole('link', { name: 'Reservar Sala VIP Aurora às 15:00' })).toHaveAttribute(
      'href',
      '/reservations/new?slotId=s-15&partySize=2',
    );
  });

  it('VIEWER vê os horários como texto, sem link', () => {
    render(<PublicResourceCard layout={layout} card={aurora()} user={VIEWER} {...base} />);
    expect(screen.getByText('13:00').closest('a')).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('acima da capacidade: esmaecido, com o aviso, e os horários continuam', () => {
    render(
      <PublicResourceCard
        layout={layout}
        card={aurora({ overCapacity: true })}
        user={null}
        {...base}
        people={14}
      />,
    );
    const article = screen.getByRole('article', { name: 'Sala VIP Aurora' });
    expect(article).toHaveClass(layout === 'desktop' ? 'opacity-55' : 'opacity-50');
    expect(within(article).getByText('Comporta até 12 pessoas')).toHaveClass('text-error');
    expect(within(article).getByText('13:00')).toBeInTheDocument();
  });

  it('dentro da capacidade: sem aviso e sem esmaecer', () => {
    render(<PublicResourceCard layout={layout} card={aurora()} user={null} {...base} />);
    const article = screen.getByRole('article', { name: 'Sala VIP Aurora' });
    expect(article).not.toHaveClass('opacity-55');
    expect(article).not.toHaveClass('opacity-50');
    expect(screen.queryByText(/Comporta até/)).toBeNull();
  });

  it('chip de capacidade sobre a foto', () => {
    render(<PublicResourceCard layout={layout} card={aurora()} user={null} {...base} />);
    expect(screen.getByText('Até 12 pessoas')).toHaveClass('absolute');
  });

  it('mais de 3 horários: os 3 primeiros e "e mais N"', () => {
    render(<PublicResourceCard layout={layout} card={fuel()} user={null} {...base} />);
    expect(screen.getAllByRole('link', { name: /^Reservar Abastecimento/ })).toHaveLength(3);
    expect(screen.queryByText('18:00')).toBeNull();
    expect(screen.getByText('e mais 2')).toBeInTheDocument();
  });

  it('serviço não leva partySize e não tem chip de capacidade', () => {
    render(<PublicResourceCard layout={layout} card={fuel()} user={AGENT} {...base} />);
    expect(
      screen.getByRole('link', { name: 'Reservar Abastecimento Jet A-1 às 15:30' }),
    ).toHaveAttribute('href', '/reservations/new?slotId=f-0');
    expect(screen.queryByText(/Até \d+ pessoas/)).toBeNull();
  });
});

describe('PublicResourceCard: sem horário no dia', () => {
  const empty = (nextDay: CardData['nextDay']) => aurora({ times: [], nextDay });

  it('desktop: "Sem horários livres hoje." e o próximo dia', () => {
    render(
      <PublicResourceCard
        layout="desktop"
        card={empty({ date: '2026-12-18', time: '09:00' })}
        user={null}
        {...base}
      />,
    );
    expect(screen.getByText('Sem horários livres hoje.')).toHaveClass('text-error');
    expect(screen.getByText('Próximo: 18 dez, 09:00')).toHaveClass('text-ink-secondary');
    expect(screen.queryByText('Livre às')).toBeNull();
  });

  it('desktop: sem próximo em 7 dias, só "Sem horários livres hoje."', () => {
    render(<PublicResourceCard layout="desktop" card={empty(null)} user={null} {...base} />);
    expect(screen.getByText('Sem horários livres hoje.')).toBeInTheDocument();
    expect(screen.queryByText(/Próximo:/)).toBeNull();
  });

  it('em outro dia não diz "hoje"', () => {
    render(
      <PublicResourceCard
        layout="desktop"
        card={empty(null)}
        user={null}
        {...base}
        date="2026-12-20"
      />,
    );
    expect(screen.getByText('Sem horários livres neste dia.')).toBeInTheDocument();
  });

  it('com período escolhido: "Sem horários livres neste período." e o próximo', () => {
    render(
      <PublicResourceCard
        layout="desktop"
        card={empty({ date: '2026-12-18', time: '09:00' })}
        user={null}
        {...base}
        period="morning"
      />,
    );
    expect(screen.getByText('Sem horários livres neste período.')).toHaveClass('text-error');
    expect(screen.getByText('Próximo: 18 dez, 09:00')).toBeInTheDocument();
  });

  it('celular: só o próximo, em vermelho (MobileHome.dc.html:74)', () => {
    render(
      <PublicResourceCard
        layout="mobile"
        card={empty({ date: '2026-12-18', time: '09:00' })}
        user={null}
        {...base}
      />,
    );
    expect(screen.getByText('Próximo: 18 dez, 09:00')).toHaveClass('text-error');
    expect(screen.queryByText('Sem horários livres hoje.')).toBeNull();
  });

  it('desktop com horários: "Livre às" antes dos chips', () => {
    render(<PublicResourceCard layout="desktop" card={aurora()} user={null} {...base} />);
    expect(screen.getByText('Livre às')).toBeInTheDocument();
  });
});

describe('MobileServiceRow (MobileHome.dc.html:108-112)', () => {
  it('linha com ícone, nome que leva à galeria e o resumo dos horários', () => {
    render(<MobileServiceRow card={fuel()} {...base} />);
    expect(screen.getByRole('link', { name: 'Abastecimento Jet A-1' })).toHaveAttribute(
      'href',
      '/resources/abastecimento-jet-a1?data=2026-12-17&pessoas=2',
    );
    expect(screen.getByText('5 horários, a partir de 15:30')).toBeInTheDocument();
  });

  it('sem horário: o próximo em vermelho; sem próximo, "Sem horários livres hoje."', () => {
    const { unmount } = render(
      <MobileServiceRow
        card={fuel({ times: [], nextDay: { date: '2026-12-18', time: '07:00' } })}
        {...base}
      />,
    );
    expect(screen.getByText('Próximo: 18 dez, 07:00')).toHaveClass('text-error');
    unmount();
    render(<MobileServiceRow card={fuel({ times: [], nextDay: null })} {...base} />);
    expect(screen.getByText('Sem horários livres hoje.')).toHaveClass('text-error');
  });
});

describe('área de toque dos horários (≥ 44px sem mudar o desenho)', () => {
  // Altura do chip: 25px medidos no build de produção com a Geist no celular (13px, py 4); no
  // desktop, 14px com py 5 dá ~27px. O pseudo-elemento soma 10px em cima e 10px embaixo (inset-y −2.5).
  const CHIP_HEIGHT = { mobile: 25, desktop: 27 } as const;
  const SPACING_PX = 4;

  it.each(['desktop', 'mobile'] as const)('%s: chip + 2 × recuo ≥ 44px', (layout) => {
    render(<PublicResourceCard layout={layout} card={aurora()} user={null} {...base} />);
    const time = screen.getByRole('link', { name: 'Reservar Sala VIP Aurora às 13:00' });
    const inset = [...time.classList]
      .map((c) => /^before:-inset-y-(\d+(?:\.\d+)?)$/.exec(c)?.[1])
      .find(Boolean);
    expect(inset).toBeDefined();
    expect(CHIP_HEIGHT[layout] + 2 * Number(inset) * SPACING_PX).toBeGreaterThanOrEqual(44);
  });
});
