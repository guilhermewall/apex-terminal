import type { FaqItem } from './faq';

/** Versões longas do desktop (Home.dc.html:261-267), literais. */
export const FAQ_DESKTOP: readonly FaqItem[] = [
  {
    question: 'Até quando posso cancelar uma reserva?',
    answer:
      'Até 4 horas antes do início do horário. Depois disso o sistema bloqueia o cancelamento e a equipe do terminal precisa ser avisada no balcão.',
  },
  {
    question: 'Quem confirma a minha reserva?',
    answer:
      'Toda reserva começa como pendente. Um agente ou administrador do terminal confere os dados e confirma. A partir da confirmação, o horário é só seu: ninguém mais consegue reservar o mesmo recurso nesse intervalo.',
  },
  {
    question: 'Como funciona o check-in?',
    answer:
      'Ao chegar, apresente o código da reserva (APX e quatro caracteres) e um documento a um agente. Ele registra o check-in e libera o recurso. Depois do uso, o agente conclui o atendimento.',
  },
  {
    question: 'Quantas pessoas posso levar?',
    answer:
      'Cada sala e gate mostra a capacidade. O número de pessoas da reserva inclui o passageiro e os acompanhantes e não pode passar desse limite. Hangares recebem uma aeronave por vez e serviços de solo não contam pessoas.',
  },
  {
    question: 'Preciso de conta para ver os horários?',
    answer:
      'Não. Os horários livres ficam abertos para qualquer pessoa. As reservas são feitas pela equipe do terminal: fale com a recepção ou com o seu operador. Quem é da equipe entra com a conta criada pela administração e, depois do login, volta ao horário escolhido.',
  },
];

/** Versões curtas do celular (MobileHome.dc.html:143-149), literais. */
export const FAQ_MOBILE: readonly FaqItem[] = [
  {
    question: 'Até quando posso cancelar?',
    answer:
      'Até 4 horas antes do início do horário. Depois disso, avise a equipe no balcão do Terminal E.',
  },
  {
    question: 'Quem confirma a reserva?',
    answer:
      'Toda reserva começa pendente. Um agente ou administrador do terminal confirma, e a partir daí o horário é só seu.',
  },
  {
    question: 'Como funciona o check-in?',
    answer:
      'Apresente o código da reserva e um documento a um agente na chegada. Ele registra o check-in e libera o recurso.',
  },
  {
    question: 'Quantas pessoas posso levar?',
    answer:
      'O número de pessoas inclui o passageiro e os acompanhantes e não pode passar da capacidade do recurso. Hangares recebem uma aeronave e serviços não contam pessoas.',
  },
  {
    question: 'Preciso de conta para ver horários?',
    answer:
      'Não. Para reservar, entre com a conta criada pela administração; você volta ao horário que escolheu.',
  },
];
