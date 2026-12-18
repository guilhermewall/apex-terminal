import { describe, expect, it, vi } from 'vitest';
import { BrevoMailer, BrevoMailerError } from './brevo-mailer';

const message = {
  to: 'maria@example.com',
  subject: 'Reserva APX-K7QM cancelada',
  html: '<p>Maria Souza 529.982.247-25</p>',
  text: 'Maria Souza 529.982.247-25',
};

function setup(fetchImpl: typeof fetch) {
  const info = vi.fn();
  const mailer = new BrevoMailer(
    { info, setContext: vi.fn() } as never,
    { apiKey: 'chave-secreta', fromEmail: 'nao-responda@apex.dev', fromName: 'Apex Terminal' },
    fetchImpl,
  );
  return { mailer, info };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

describe('BrevoMailer', () => {
  it('faz POST na API da Brevo com URL, headers e corpo exatos', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201, { messageId: '<abc@brevo>' }));
    const { mailer } = setup(fetchMock);

    await mailer.send(message);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      'api-key': 'chave-secreta',
      'content-type': 'application/json',
      accept: 'application/json',
    });
    expect(JSON.parse(init.body)).toEqual({
      sender: { name: 'Apex Terminal', email: 'nao-responda@apex.dev' },
      to: [{ email: 'maria@example.com' }],
      subject: message.subject,
      htmlContent: message.html,
      textContent: message.text,
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('em 201 loga destinatário mascarado, assunto e messageId, nunca o corpo', async () => {
    const { mailer, info } = setup(
      vi.fn().mockResolvedValue(jsonResponse(201, { messageId: '<abc@brevo>' })),
    );

    await mailer.send(message);

    expect(info).toHaveBeenCalledTimes(1);
    expect(info.mock.calls[0]![0]).toEqual({
      to: 'm***@example.com',
      subject: message.subject,
      messageId: '<abc@brevo>',
    });
    const line = JSON.stringify(info.mock.calls[0]);
    expect(line).not.toContain('maria@example.com');
    expect(line).not.toContain('Maria Souza');
    expect(line).not.toContain('529.982');
    expect(line).not.toContain('htmlContent');
    expect(line).not.toContain('chave-secreta');
  });

  it('em 401 lança erro com status e code da Brevo, sem endereço nem corpo', async () => {
    const { mailer } = setup(
      vi
        .fn()
        .mockResolvedValue(jsonResponse(401, { code: 'unauthorized', message: 'Key not found' })),
    );

    const error = await mailer.send(message).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(BrevoMailerError);
    const brevo = error as BrevoMailerError;
    expect(brevo.code).toBe('BREVO_HTTP');
    expect(brevo.status).toBe(401);
    expect(brevo.brevoCode).toBe('unauthorized');
    expect(brevo.message).toContain('401');
    expect(brevo.message).toContain('unauthorized');
    expect(brevo.message).not.toContain('maria@example.com');
    expect(brevo.message).not.toContain('Maria Souza');
  });

  it('tolera corpo de erro que não é JSON', async () => {
    const { mailer } = setup(vi.fn().mockResolvedValue(new Response('<html>', { status: 502 })));

    const error = (await mailer.send(message).catch((e: unknown) => e)) as BrevoMailerError;

    expect(error.code).toBe('BREVO_HTTP');
    expect(error.status).toBe(502);
    expect(error.brevoCode).toBeUndefined();
  });

  it('em timeout lança TIMEOUT sem status', async () => {
    const timeout = Object.assign(new Error('aborted'), { name: 'TimeoutError' });
    const { mailer } = setup(vi.fn().mockRejectedValue(timeout));

    const error = (await mailer.send(message).catch((e: unknown) => e)) as BrevoMailerError;

    expect(error).toBeInstanceOf(BrevoMailerError);
    expect(error.code).toBe('TIMEOUT');
    expect(error.status).toBeUndefined();
    expect(error.message).not.toContain('maria@example.com');
  });

  it('em falha de rede lança NETWORK', async () => {
    const { mailer } = setup(vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    const error = (await mailer.send(message).catch((e: unknown) => e)) as BrevoMailerError;

    expect(error.code).toBe('NETWORK');
    expect(error.message).not.toContain('maria@example.com');
  });
});
