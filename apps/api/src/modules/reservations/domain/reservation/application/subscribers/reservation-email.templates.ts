import { escapeHtml } from '@/core/text/escape-html';
import {
  formatSaoPauloDayMonth,
  formatSaoPauloTime,
} from '@/modules/slots/domain/slot/application/use-cases/format-sao-paulo-time';
import type { MailMessage } from '@/modules/notifications/domain/mailer';
import type { ReservationDetails } from '../repositories/reservation-details.reader';

type Content = Omit<MailMessage, 'to'>;

interface Facts {
  code: string;
  resource: string;
  when: string;
  passenger: string;
  location: string;
}

function facts({ reservation, slot, resource }: ReservationDetails): Facts {
  const { startsAt, endsAt } = slot.window;
  return {
    code: reservation.code.value,
    resource: resource.name,
    when: `${formatSaoPauloDayMonth(startsAt)}, ${formatSaoPauloTime(startsAt)} às ${formatSaoPauloTime(endsAt)}`,
    passenger: reservation.passenger.fullName,
    location: resource.location,
  };
}

/** Todo valor vindo do usuário passa por escapeHtml antes de entrar no HTML. */
function render(title: string, intro: string, lines: Array<[string, string]>, outro: string) {
  const text = [
    `Olá, ${lines[0]![1]}.`,
    '',
    intro,
    '',
    ...lines.slice(1).map(([label, value]) => `${label}: ${value}`),
    ...(outro ? ['', outro] : []),
    '',
    'Apex Terminal',
  ].join('\n');
  const items = lines
    .slice(1)
    .map(([label, value]) => `<li><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</li>`)
    .join('');
  const html =
    `<h1>${escapeHtml(title)}</h1>` +
    `<p>Olá, ${escapeHtml(lines[0]![1])}.</p>` +
    `<p>${escapeHtml(intro)}</p><ul>${items}</ul>` +
    (outro ? `<p>${escapeHtml(outro)}</p>` : '') +
    '<p>Apex Terminal</p>';
  return { html, text };
}

export function confirmationEmail(details: ReservationDetails): Content {
  const f = facts(details);
  const { reservation, slot } = details;
  const startsAt = slot.window.startsAt;
  const lines: Array<[string, string]> = [
    ['Passageiro', f.passenger],
    ['Código', f.code],
    ['Recurso', f.resource],
    ['Local', f.location],
    ['Horário', f.when],
  ];
  if (reservation.notes) lines.push(['Observações', reservation.notes]);
  return {
    subject: `Reserva ${f.code} confirmada: ${f.resource}, ${formatSaoPauloDayMonth(startsAt)} ${formatSaoPauloTime(startsAt)}`,
    ...render('Reserva confirmada', 'Sua reserva foi confirmada.', lines, ''),
  };
}

export function cancellationEmail(details: ReservationDetails): Content {
  const f = facts(details);
  const { reservation } = details;
  const byConflict = reservation.wasCancelledByConflict;
  const lines: Array<[string, string]> = [
    ['Passageiro', f.passenger],
    ['Código', f.code],
    ['Recurso', f.resource],
    ['Horário', f.when],
  ];
  // No conflito (R12) o motivo guardado cita o código da reserva vencedora: não vai ao passageiro.
  if (!byConflict && reservation.cancellationReason) {
    lines.push(['Motivo', reservation.cancellationReason]);
  }
  return {
    subject: `Reserva ${f.code} cancelada`,
    ...render(
      'Reserva cancelada',
      byConflict
        ? 'Sua reserva foi cancelada porque o horário foi confirmado para outra reserva.'
        : 'Sua reserva foi cancelada.',
      lines,
      'Em caso de dúvidas, fale com a equipe do terminal.',
    ),
  };
}
