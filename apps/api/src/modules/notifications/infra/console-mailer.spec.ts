import { describe, expect, it, vi } from 'vitest';
import { ConsoleMailer, maskEmail } from './console-mailer';

describe('maskEmail', () => {
  it('mantém a primeira letra e o domínio', () => {
    expect(maskEmail('guilherme@example.com')).toBe('g***@example.com');
  });
  it('lida com valor sem arroba', () => {
    expect(maskEmail('invalido')).toBe('***');
  });
});

describe('ConsoleMailer', () => {
  it('loga destinatário mascarado e assunto, nunca o corpo', async () => {
    const info = vi.fn();
    const mailer = new ConsoleMailer({ info, setContext: vi.fn() } as never);

    await mailer.send({
      to: 'maria@example.com',
      subject: 'Reserva APX-K7QM cancelada',
      html: '<p>Maria Souza 529.982.247-25</p>',
      text: 'Maria Souza 529.982.247-25',
    });

    expect(info).toHaveBeenCalledTimes(1);
    const line = JSON.stringify(info.mock.calls[0]);
    expect(line).toContain('[Mailer] to=m***@example.com subject=\\"Reserva APX-K7QM cancelada\\"');
    expect(line).not.toContain('maria@example.com');
    expect(line).not.toContain('Maria Souza');
    expect(line).not.toContain('529.982');
  });
});
