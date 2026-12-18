import type { ResourceResponse, SlotResponse } from '@apex/contracts';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreateState, DaySlots } from '@/lib/reservations/new-reservation';

const createMock = vi.fn();
const loadDayMock = vi.fn();
vi.mock('./actions', () => ({
  createReservationAction: (...args: unknown[]) => createMock(...args),
  loadDaySlotsAction: (...args: unknown[]) => loadDayMock(...args),
}));
vi.mock('@/app/(app)/logout-action', () => ({ logoutAction: vi.fn() }));

import { NewReservationForm, type ResourceOption } from './new-reservation-form';

const KEY = '0b7c1f9e-2a44-4c1e-9d55-7f3a1e2b9c01';
const VALID_CPF = '529.982.247-25';
const DATE = '2099-12-17';

const resource = (over: Partial<ResourceResponse>): ResourceResponse => ({
  id: 'r',
  slug: 'r',
  name: 'R',
  type: 'VIP_LOUNGE',
  capacity: 12,
  capacityLabel: null,
  location: 'Terminal 1, piso superior',
  description: '',
  amenities: [],
  coverImage: '/r.jpg',
  gallery: [],
  ...over,
});
const option = (r: ResourceResponse): ResourceOption => ({
  resource: r,
  photo: { src: null, alt: `Foto de ${r.name}`, caption: r.name },
});
const RESOURCES = [
  option(resource({ id: 'r-aurora', name: 'Sala VIP Aurora', capacity: 12 })),
  option(resource({ id: 'r-boreal', name: 'Sala VIP Boreal', capacity: 6 })),
  option(resource({ id: 'r-e2', name: 'Gate E2', type: 'GATE', capacity: 16 })),
  option(
    resource({
      id: 'r-h3',
      name: 'Hangar 3',
      type: 'HANGAR',
      capacity: null,
      capacityLabel: '1 aeronave',
    }),
  ),
];

const slot = (id: string, resourceId: string, hourUtc: number, available = true): SlotResponse => ({
  id,
  resourceId,
  startsAt: `${DATE}T${String(hourUtc).padStart(2, '0')}:00:00.000Z`,
  endsAt: `${DATE}T${String(hourUtc + 1).padStart(2, '0')}:00:00.000Z`,
  available,
});
// 16:00Z = 13:00 em São Paulo
const S1 = '11111111-1111-4111-8111-111111111111';
const S2 = '22222222-2222-4222-8222-222222222222';
const S3 = '33333333-3333-4333-8333-333333333333';
const DAY: DaySlots = {
  date: DATE,
  fetchedAt: '2099-12-17T10:00:00.000Z',
  slots: [
    slot(S1, 'r-aurora', 16),
    slot(S2, 'r-aurora', 18),
    slot(S3, 'r-aurora', 20, false),
    slot('44444444-4444-4444-8444-444444444444', 'r-boreal', 16),
  ],
};

function renderForm(props: Partial<Parameters<typeof NewReservationForm>[0]> = {}) {
  return render(
    <NewReservationForm
      initialKey={KEY}
      today="2099-12-17"
      date={DATE}
      resources={RESOURCES}
      day={DAY}
      user={{ name: 'Marina Alves', role: 'AGENT' }}
      {...props}
    />,
  );
}

const desktopGrid = () => screen.getByRole('region', { name: 'Escolha o recurso' });
const card = (name: string) =>
  within(desktopGrid()).getByRole('button', { name: new RegExp(name) });
const passenger = () => screen.getByRole('group', { name: 'Passageiro principal' });
const times = () => screen.getByRole('group', { name: 'Horário' });
const submit = () => screen.getAllByRole('button', { name: 'Criar reserva' })[0]!;
const hidden = (container: HTMLElement, name: string) =>
  container.querySelector<HTMLInputElement>(`input[type="hidden"][name="${name}"]`);

async function fillPassenger(user: ReturnType<typeof userEvent.setup>, document = VALID_CPF) {
  await user.type(screen.getByLabelText('Nome completo'), 'Beatriz Nogueira');
  await user.type(screen.getByLabelText('Documento'), document);
  await user.type(screen.getByLabelText('E-mail para confirmação'), 'beatriz@nogueira.aero');
}

beforeEach(() => {
  createMock.mockReset();
  loadDayMock.mockReset();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo; // jsdom não implementa
});

describe('NewReservationForm: recurso e capacidade', () => {
  it('Pessoas acima da capacidade: esmaece quem não comporta, erro no campo e botão desabilitado', async () => {
    const user = userEvent.setup();
    renderForm({ initialResourceId: 'r-boreal' });
    const inc = within(passenger()).getByRole('button', { name: 'Mais uma pessoa' });
    for (let i = 0; i < 6; i++) await user.click(inc);

    expect(card('Sala VIP Boreal').className).toContain('opacity-60');
    expect(card('Sala VIP Boreal')).toHaveTextContent('Pequena para 7 pessoas');
    expect(card('Sala VIP Aurora').className).not.toContain('opacity-60');
    expect(card('Hangar 3').className).not.toContain('opacity-60');
    expect(
      within(passenger()).getByText(
        'A Sala VIP Boreal recebe até 6 pessoas. Reduza o grupo ou escolha a Sala VIP Aurora (até 12).',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ajuste o número de pessoas' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reduza as pessoas' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Criar reserva' })).toBeNull();
  });

  it('o card escolhido fica pressionado; recurso sem capacidade esconde Pessoas', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(card('Hangar 3'));
    expect(card('Hangar 3')).toHaveAttribute('aria-pressed', 'true');
    expect(within(passenger()).queryByRole('group', { name: 'Pessoas' })).toBeNull();
  });
});

describe('NewReservationForm: horários', () => {
  it('horário já confirmado fica desabilitado e riscado, com "Já confirmado"', () => {
    renderForm({ initialResourceId: 'r-aurora' });
    const taken = within(times()).getByRole('button', { name: /17:00–18:00/ });
    expect(taken).toBeDisabled();
    expect(taken).toHaveTextContent('Já confirmado');
    expect(taken.className).toContain('line-through');
  });

  it('o horário escolhido tem o anel latão e aria-pressed; o resumo mostra o início', async () => {
    const user = userEvent.setup();
    const { container } = renderForm({ initialResourceId: 'r-aurora' });
    const first = within(times()).getByRole('button', { name: /13:00–14:00/ });
    await user.click(first);
    expect(first).toHaveAttribute('aria-pressed', 'true');
    expect(first).toHaveTextContent('Selecionado');
    expect(first.className).toContain('shadow-slot-selected');
    expect(hidden(container, 'slotId')).toHaveValue(S1);
    expect(screen.getByRole('region', { name: 'Resumo da reserva' })).toHaveTextContent('13:00');
  });

  it('?slotId= pré-seleciona recurso, dia e horário', () => {
    const { container } = renderForm({ initialResourceId: 'r-aurora', initialSlotId: S2 });
    expect(card('Sala VIP Aurora')).toHaveAttribute('aria-pressed', 'true');
    expect(within(times()).getByRole('button', { name: /15:00–16:00/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(hidden(container, 'slotId')).toHaveValue(S2);
    expect(hidden(container, 'date')).toHaveValue(DATE);
  });

  describe('pré-seleção por ?slotId= (só falta o passageiro)', () => {
    const mockMedia = (desktop: boolean) =>
      vi.fn((query: string) => ({
        matches: query.includes('min-width') ? desktop : false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
    const chip = (name: string) => within(desktopGrid()).getByRole('button', { name });

    beforeEach(() => {
      Element.prototype.scrollIntoView = vi.fn();
      vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
        cb(0);
        return 0;
      });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('no desktop ativa o filtro do tipo e foca "Nome completo", rolando até o passageiro', () => {
      window.matchMedia = mockMedia(true) as unknown as typeof window.matchMedia;
      renderForm({ initialResourceId: 'r-h3', initialSlotId: S1 });
      expect(chip('Hangar')).toHaveAttribute('aria-pressed', 'true');
      expect(chip('Todos')).toHaveAttribute('aria-pressed', 'false');
      expect(card('Hangar 3')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByLabelText('Nome completo')).toHaveFocus();
      // Rola até o "Horário": o horário escolhido e o passageiro, logo abaixo, ficam na vista.
      const scroll = vi.mocked(Element.prototype.scrollIntoView);
      expect(scroll).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
      const slotsPanel = document.querySelector('[id$="-slots"]');
      expect(slotsPanel).not.toBeNull();
      expect(scroll.mock.contexts[0]).toBe(slotsPanel);
    });

    it('no celular não move o foco (evita abrir o teclado)', () => {
      window.matchMedia = mockMedia(false) as unknown as typeof window.matchMedia;
      renderForm({ initialResourceId: 'r-aurora', initialSlotId: S1 });
      expect(screen.getByLabelText('Nome completo')).not.toHaveFocus();
      expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    });

    it('sem horário no link, ou com horário que não dá mais, fica em "Todos" e sem foco', () => {
      window.matchMedia = mockMedia(true) as unknown as typeof window.matchMedia;
      const first = renderForm({ initialResourceId: 'r-h3' });
      expect(chip('Todos')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByLabelText('Nome completo')).not.toHaveFocus();
      first.unmount();
      renderForm({ notice: { title: 'Esse horário não está mais disponível' } });
      expect(chip('Todos')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByLabelText('Nome completo')).not.toHaveFocus();
    });
  });

  it('slot do link que não dá mais: banner e nada selecionado', () => {
    const { container } = renderForm({
      notice: {
        title: 'O Gate E2 das 14:30 já foi confirmado para outra reserva.',
        detail: 'Escolha outro horário.',
      },
    });
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent(
      'O Gate E2 das 14:30 já foi confirmado para outra reserva.',
    );
    expect(hidden(container, 'slotId')).toHaveValue('');
    for (const name of ['Sala VIP Aurora', 'Sala VIP Boreal', 'Gate E2', 'Hangar 3']) {
      expect(card(name)).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('trocar o dia lê os horários pela action, sem perder o que foi digitado', async () => {
    const user = userEvent.setup();
    loadDayMock.mockResolvedValueOnce({
      ok: true,
      day: {
        date: '2099-12-18',
        fetchedAt: 'x',
        slots: [
          {
            ...slot('55555555-5555-4555-8555-555555555555', 'r-aurora', 12),
            startsAt: '2099-12-18T12:00:00.000Z',
            endsAt: '2099-12-18T13:00:00.000Z',
          },
        ],
      },
    });
    renderForm({ initialResourceId: 'r-aurora', initialSlotId: S1 });
    await user.type(screen.getByLabelText('Nome completo'), 'Beatriz');
    fireEvent.change(screen.getByLabelText('Dia'), { target: { value: '2099-12-18' } });
    expect(loadDayMock).toHaveBeenCalledWith('2099-12-18');
    expect(await within(times()).findByRole('button', { name: /09:00–10:00/ })).toBeInTheDocument();
    expect(within(times()).queryByRole('button', { name: /13:00–14:00/ })).toBeNull();
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Beatriz');
  });
});

describe('NewReservationForm: envio', () => {
  it('valida no client com o contrato: CPF inválido não chama a action', async () => {
    const user = userEvent.setup();
    renderForm({ initialResourceId: 'r-aurora', initialSlotId: S1 });
    await fillPassenger(user, '12.345.678');
    await user.click(submit());
    expect(screen.getByLabelText('Documento')).toHaveAccessibleDescription(
      'Informe o CPF completo (11 dígitos) ou o número do passaporte.',
    );
    expect(createMock).not.toHaveBeenCalled();
  });

  it('sem horário escolhido pede o horário', async () => {
    const user = userEvent.setup();
    renderForm({ initialResourceId: 'r-aurora' });
    await fillPassenger(user);
    await user.click(submit());
    expect(within(times()).getByText('Escolha um horário.')).toBeInTheDocument();
    expect(createMock).not.toHaveBeenCalled();
  });

  it('duplo clique: o botão fica pendente e a action roda uma vez, com a chave da montagem', async () => {
    const user = userEvent.setup();
    // Fica pendente até o fim do teste; resolvida no final, porque o React 19 enreda as transições
    // assíncronas pendentes e uma que nunca termina seguraria as dos testes seguintes.
    let finish: (state: CreateState) => void = () => {};
    createMock.mockReturnValue(new Promise<CreateState>((resolve) => (finish = resolve)));
    const { container } = renderForm({ initialResourceId: 'r-aurora', initialSlotId: S1 });
    await fillPassenger(user);
    expect(hidden(container, 'idempotencyKey')).toHaveValue(KEY);
    const button = submit();
    await user.dblClick(button);
    await user.click(button);
    expect(createMock).toHaveBeenCalledTimes(1);
    const data = createMock.mock.calls[0]![1] as FormData;
    expect(data.get('idempotencyKey')).toBe(KEY);
    expect(data.get('slotId')).toBe(S1);
    expect(data.get('partySize')).toBe('1');
    expect(data.get('passenger.fullName')).toBe('Beatriz Nogueira');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await act(async () => finish({ idempotencyKey: KEY }));
  });

  it('409: banner do protótipo, horários atualizados, seleção desfeita e a chave nova vai no campo', async () => {
    const user = userEvent.setup();
    const NEW_KEY = '9a9a9a9a-2a44-4c1e-9d55-7f3a1e2b9c01';
    const state: CreateState = {
      idempotencyKey: NEW_KEY,
      banner: {
        code: 'SLOT_NOT_AVAILABLE',
        message: 'Este horário não está mais disponível.',
        title: 'A Sala VIP Aurora das 13:00 acabou de ser confirmada para outra reserva.',
        detail: 'Escolha outro horário. Os horários abaixo já estão atualizados.',
      },
      daySlots: {
        ...DAY,
        slots: DAY.slots.map((s) => (s.id === S1 ? { ...s, available: false } : s)),
      },
    };
    createMock.mockResolvedValueOnce(state);
    const { container } = renderForm({ initialResourceId: 'r-aurora', initialSlotId: S1 });
    await fillPassenger(user);
    await user.click(submit());

    const alert = await screen.findByText(
      'A Sala VIP Aurora das 13:00 acabou de ser confirmada para outra reserva.',
    );
    expect(alert.closest('[role="alert"]')).toHaveTextContent(
      'Escolha outro horário. Os horários abaixo já estão atualizados.',
    );
    const lost = within(times()).getByRole('button', { name: /13:00–14:00/ });
    expect(lost).toBeDisabled();
    expect(lost).toHaveTextContent('Já confirmado');
    expect(hidden(container, 'slotId')).toHaveValue('');
    expect(hidden(container, 'idempotencyKey')).toHaveValue(NEW_KEY);
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Beatriz Nogueira');
  });

  it('422 da API no partySize (R7) aparece no campo Pessoas', async () => {
    const user = userEvent.setup();
    createMock.mockResolvedValueOnce({
      idempotencyKey: KEY,
      fieldErrors: { partySize: 'Sala VIP Aurora recebe até 12 pessoas.' },
    } satisfies CreateState);
    renderForm({ initialResourceId: 'r-aurora', initialSlotId: S1 });
    await fillPassenger(user);
    await user.click(submit());
    expect(
      await within(passenger()).findByText('Sala VIP Aurora recebe até 12 pessoas.'),
    ).toBeInTheDocument();
  });

  it('erro sem campo (403, rede) vira banner', async () => {
    const user = userEvent.setup();
    createMock.mockResolvedValueOnce({
      idempotencyKey: KEY,
      banner: { code: 'FORBIDDEN_ACTION', message: 'Seu papel não permite esta ação.' },
    } satisfies CreateState);
    renderForm({ initialResourceId: 'r-aurora', initialSlotId: S1 });
    await fillPassenger(user);
    await user.click(submit());
    expect((await screen.findAllByRole('alert'))[0]).toHaveTextContent(
      'Seu papel não permite esta ação.',
    );
  });
});

describe('NewReservationForm: etapas no celular', () => {
  it('sem recurso abre em "Escolha o recurso"; com recurso, no formulário; ?step=resource força a escolha', () => {
    const { container, unmount } = renderForm();
    expect(container.querySelector('[data-mobile-step="resource"]')).not.toHaveClass('hidden');
    expect(container.querySelector('[data-mobile-step="form"]')).toHaveClass('max-md:hidden');
    unmount();

    const second = renderForm({ initialResourceId: 'r-aurora' });
    expect(second.container.querySelector('[data-mobile-step="resource"]')).toHaveClass('hidden');
    expect(second.container.querySelector('[data-mobile-step="form"]')).not.toHaveClass(
      'max-md:hidden',
    );
    second.unmount();

    const third = renderForm({ initialResourceId: 'r-aurora', initialStep: 'resource' });
    expect(third.container.querySelector('[data-mobile-step="resource"]')).not.toHaveClass(
      'hidden',
    );
  });

  it('escolher um recurso no celular leva ao formulário pela URL (history.pushState)', async () => {
    const user = userEvent.setup();
    const push = vi.spyOn(window.history, 'pushState');
    const { container } = renderForm();
    const list = container.querySelector('[data-mobile-step="resource"]') as HTMLElement;
    await act(async () => {
      await user.click(within(list).getByRole('button', { name: /Gate E2/ }));
    });
    expect(push).toHaveBeenCalled();
    const url = String(push.mock.calls.at(-1)![2]);
    expect(url).toContain('resourceId=r-e2');
    expect(url).not.toContain('step=resource');
    push.mockRestore();
  });

  it('vindo de ?step=resource, escolher um recurso vai ao formulário e a URL perde o step', async () => {
    const user = userEvent.setup();
    const replace = vi.spyOn(window.history, 'replaceState');
    const push = vi.spyOn(window.history, 'pushState');
    const { container } = renderForm({ initialResourceId: 'r-aurora', initialStep: 'resource' });
    const list = container.querySelector('[data-mobile-step="resource"]') as HTMLElement;
    expect(list).not.toHaveClass('hidden');
    await act(async () => {
      await user.click(within(list).getByRole('button', { name: /Gate E2/ }));
    });
    expect(container.querySelector('[data-mobile-step="resource"]')).toHaveClass('hidden');
    expect(container.querySelector('[data-mobile-step="form"]')).not.toHaveClass('max-md:hidden');
    const urls = [push, replace]
      .flatMap((spy) =>
        spy.mock.calls.map((c, i) => [spy.mock.invocationCallOrder[i]!, c[2]] as const),
      )
      .sort((a, b) => a[0] - b[0])
      .map(([, url]) => String(url));
    expect(urls.at(-1)).not.toContain('step=resource');
    expect(urls.at(-1)).toContain('resourceId=r-e2');

    // "Trocar" volta para a escolha, com o step na URL
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Trocar' }));
    });
    expect(container.querySelector('[data-mobile-step="resource"]')).not.toHaveClass('hidden');
    expect(String(push.mock.calls.at(-1)![2])).toContain('step=resource');

    // Voltar do navegador (popstate) segue a URL
    window.history.pushState(null, '', '/reservations/new?resourceId=r-e2');
    await act(async () => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(container.querySelector('[data-mobile-step="resource"]')).toHaveClass('hidden');
    replace.mockRestore();
    push.mockRestore();
  });
});
