import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RetryButton, RetryStatus } from './retry';

const KEY = 'apex:retry-at';
const here = () => location.pathname + location.search;
const stamp = (at: number, path = here()) =>
  sessionStorage.setItem(KEY, JSON.stringify({ at, path }));

describe('RetryButton', () => {
  beforeEach(() => sessionStorage.clear());

  it('marca a hora da tentativa e chama onRetry', async () => {
    const onRetry = vi.fn();
    render(<RetryButton onRetry={onRetry}>Tentar novamente</RetryButton>);
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(onRetry).toHaveBeenCalledOnce();
    const stored = JSON.parse(sessionStorage.getItem(KEY)!);
    expect(stored.at).toBeGreaterThan(0);
    expect(stored.path).toBe(location.pathname + location.search);
  });
});

describe('RetryStatus', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    // 17 dez 2026, 17:53 UTC = 14:53 em São Paulo
    vi.setSystemTime(new Date('2026-12-17T17:53:20Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('sem tentativa recente não mostra nada', () => {
    const { container } = render(<RetryStatus />);
    expect(container).toBeEmptyDOMElement();
  });

  it('logo depois de tentar de novo e falhar: "Ainda sem resposta às 14:53."', () => {
    stamp(Date.now() - 2_000);
    render(<RetryStatus />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Ainda sem resposta às 14:53. Se continuar, avise a equipe de TI do terminal.',
    );
  });

  it('tentativa em outro endereço não conta (outro erro, não a mesma tentativa)', () => {
    stamp(Date.now() - 2_000, '/network-error-de-outra-pagina');
    const { container } = render(<RetryStatus />);
    expect(container).toBeEmptyDOMElement();
  });

  it('tentativa antiga (mais de 1 min) não conta', () => {
    stamp(Date.now() - 61_000);
    const { container } = render(<RetryStatus />);
    expect(container).toBeEmptyDOMElement();
  });
});
