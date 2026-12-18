import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Faq } from './faq';
import { FaqSection } from './faq-section';

// Literais do protótipo: Home.dc.html:261-267 (desktop) e MobileHome.dc.html:143-149 (celular).
const LONG = [
  [
    'Até quando posso cancelar uma reserva?',
    'Até 4 horas antes do início do horário. Depois disso o sistema bloqueia o cancelamento e a equipe do terminal precisa ser avisada no balcão.',
  ],
  [
    'Quem confirma a minha reserva?',
    'Toda reserva começa como pendente. Um agente ou administrador do terminal confere os dados e confirma. A partir da confirmação, o horário é só seu: ninguém mais consegue reservar o mesmo recurso nesse intervalo.',
  ],
  [
    'Como funciona o check-in?',
    'Ao chegar, apresente o código da reserva (APX e quatro caracteres) e um documento a um agente. Ele registra o check-in e libera o recurso. Depois do uso, o agente conclui o atendimento.',
  ],
  [
    'Quantas pessoas posso levar?',
    'Cada sala e gate mostra a capacidade. O número de pessoas da reserva inclui o passageiro e os acompanhantes e não pode passar desse limite. Hangares recebem uma aeronave por vez e serviços de solo não contam pessoas.',
  ],
  [
    'Preciso de conta para ver os horários?',
    'Não. Os horários livres ficam abertos para qualquer pessoa. As reservas são feitas pela equipe do terminal: fale com a recepção ou com o seu operador. Quem é da equipe entra com a conta criada pela administração e, depois do login, volta ao horário escolhido.',
  ],
] as const;
const SHORT = [
  [
    'Até quando posso cancelar?',
    'Até 4 horas antes do início do horário. Depois disso, avise a equipe no balcão do Terminal E.',
  ],
  [
    'Quem confirma a reserva?',
    'Toda reserva começa pendente. Um agente ou administrador do terminal confirma, e a partir daí o horário é só seu.',
  ],
  [
    'Como funciona o check-in?',
    'Apresente o código da reserva e um documento a um agente na chegada. Ele registra o check-in e libera o recurso.',
  ],
  [
    'Quantas pessoas posso levar?',
    'O número de pessoas inclui o passageiro e os acompanhantes e não pode passar da capacidade do recurso. Hangares recebem uma aeronave e serviços não contam pessoas.',
  ],
  [
    'Preciso de conta para ver horários?',
    'Não. Para reservar, entre com a conta criada pela administração; você volta ao horário que escolheu.',
  ],
] as const;

const items = LONG.map(([question, answer]) => ({ question, answer }));

describe('Faq (acordeão de um item aberto)', () => {
  it('começa com o primeiro item aberto (open: 0)', () => {
    render(<Faq items={items} variant="desktop" />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(5);
    expect(buttons[0]).toHaveAttribute('aria-expanded', 'true');
    for (const button of buttons.slice(1)) expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(LONG[0][1])).toBeVisible();
    expect(screen.getByText(LONG[1][1])).not.toBeVisible();
  });

  it('aria-controls aponta para a resposta do próprio item', () => {
    render(<Faq items={items} variant="desktop" />);
    for (const [index, button] of screen.getAllByRole('button').entries()) {
      const id = button.getAttribute('aria-controls');
      expect(id).toBeTruthy();
      const panel = document.getElementById(id!);
      expect(panel).toHaveTextContent(LONG[index]![1]);
    }
  });

  it('abrir outro fecha o anterior; clicar no aberto fecha', async () => {
    const user = userEvent.setup();
    render(<Faq items={items} variant="desktop" />);
    const [first, second] = screen.getAllByRole('button');
    await user.click(second!);
    expect(second).toHaveAttribute('aria-expanded', 'true');
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(LONG[1][1])).toBeVisible();
    expect(screen.getByText(LONG[0][1])).not.toBeVisible();

    await user.click(second!);
    expect(second).toHaveAttribute('aria-expanded', 'false');
    for (const button of screen.getAllByRole('button')) {
      expect(button).toHaveAttribute('aria-expanded', 'false');
    }
  });

  it('o "+" gira 45° no aberto, com círculo tint; sem transição com prefers-reduced-motion', () => {
    render(<Faq items={items} variant="desktop" />);
    const [open, closed] = screen.getAllByRole('button');
    const openIcon = open!.querySelector('[data-faq-icon]')!;
    const closedIcon = closed!.querySelector('[data-faq-icon]')!;
    expect(openIcon).toHaveClass('rotate-45', 'bg-tint');
    expect(closedIcon).not.toHaveClass('rotate-45');
    expect(closedIcon).not.toHaveClass('bg-tint');
    expect(openIcon).toHaveClass(
      'transition-transform',
      'duration-200',
      'motion-reduce:transition-none',
    );
  });

  it('cada pergunta é um botão dentro de um h3', () => {
    render(<Faq items={items} variant="mobile" />);
    expect(screen.getByRole('heading', { level: 3, name: SHORT[2][0] })).toContainElement(
      screen.getByRole('button', { name: SHORT[2][0] }),
    );
  });
});

describe('FaqSection', () => {
  it('âncora #duvidas e o título do protótipo', () => {
    const { container } = render(<FaqSection />);
    const section = container.querySelector('section#duvidas');
    expect(section).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Dúvidas sobre reservas' })).toBeVisible();
    expect(
      screen.getByText(
        'As regras valem para todos os recursos do terminal. Ainda com dúvida? Fale com a equipe no balcão do Terminal E.',
      ),
    ).toHaveClass('hidden', 'md:block');
  });

  it('desktop: as cinco perguntas e respostas longas, literais; só a partir de md', () => {
    const { container } = render(<FaqSection />);
    const desktop = container.querySelector('[data-faq="desktop"]') as HTMLElement;
    expect(desktop).toHaveClass('hidden', 'md:flex');
    const buttons = within(desktop).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(LONG.map(([q]) => q));
    for (const [index, button] of buttons.entries()) {
      expect(document.getElementById(button.getAttribute('aria-controls')!)).toHaveTextContent(
        LONG[index]![1],
      );
    }
  });

  it('celular: as cinco perguntas e respostas curtas, literais; escondidas a partir de md', () => {
    const { container } = render(<FaqSection />);
    const mobile = container.querySelector('[data-faq="mobile"]') as HTMLElement;
    expect(mobile).toHaveClass('md:hidden');
    const buttons = within(mobile).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(SHORT.map(([q]) => q));
    for (const [index, button] of buttons.entries()) {
      expect(document.getElementById(button.getAttribute('aria-controls')!)).toHaveTextContent(
        SHORT[index]![1],
      );
    }
  });
});
