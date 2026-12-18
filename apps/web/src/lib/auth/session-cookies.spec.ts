import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ACCESS_COOKIE_MAX_AGE,
  REFRESH_COOKIE_MAX_AGE,
  clearedSessionCookies,
  rewriteCookieHeader,
  sessionCookies,
} from './session-cookies';

afterEach(() => vi.unstubAllEnvs());

describe('sessionCookies', () => {
  it('grava apex_at e apex_rt httpOnly, lax, path / e com a validade de cada token', () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(sessionCookies({ accessToken: 'at', refreshToken: 'rt' })).toEqual([
      {
        name: 'apex_at',
        value: 'at',
        options: { httpOnly: true, sameSite: 'lax', path: '/', secure: false, maxAge: 900 },
      },
      {
        name: 'apex_rt',
        value: 'rt',
        options: { httpOnly: true, sameSite: 'lax', path: '/', secure: false, maxAge: 604_800 },
      },
    ]);
    expect(ACCESS_COOKIE_MAX_AGE).toBe(15 * 60);
    expect(REFRESH_COOKIE_MAX_AGE).toBe(7 * 24 * 60 * 60);
  });

  it('marca secure em produção', () => {
    vi.stubEnv('NODE_ENV', 'production');
    for (const cookie of sessionCookies({ accessToken: 'at', refreshToken: 'rt' })) {
      expect(cookie.options.secure).toBe(true);
    }
  });

  it('apaga os dois cookies com maxAge 0 e as mesmas opções', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(clearedSessionCookies()).toEqual([
      {
        name: 'apex_at',
        value: '',
        options: { httpOnly: true, sameSite: 'lax', path: '/', secure: true, maxAge: 0 },
      },
      {
        name: 'apex_rt',
        value: '',
        options: { httpOnly: true, sameSite: 'lax', path: '/', secure: true, maxAge: 0 },
      },
    ]);
  });
});

describe('rewriteCookieHeader', () => {
  it('troca os valores existentes e preserva os outros cookies', () => {
    expect(
      rewriteCookieHeader('theme=dark; apex_at=old; apex_rt=oldrt', {
        apex_at: 'new',
        apex_rt: 'newrt',
      }),
    ).toBe('theme=dark; apex_at=new; apex_rt=newrt');
  });

  it('acrescenta os que faltam e remove os marcados com null', () => {
    expect(rewriteCookieHeader('apex_rt=old; x=1', { apex_at: 'new', apex_rt: null })).toBe(
      'x=1; apex_at=new',
    );
    expect(rewriteCookieHeader(null, { apex_at: 'a' })).toBe('apex_at=a');
  });
});
