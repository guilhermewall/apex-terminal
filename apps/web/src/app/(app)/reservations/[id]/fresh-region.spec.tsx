import { act, render, screen } from '@testing-library/react';
import { Suspense, use } from 'react';
import { describe, expect, it } from 'vitest';
import { FreshRegion } from './fresh-region';

function Slow({ promise }: { promise: Promise<string> }) {
  return <p>{use(promise)}</p>;
}

/** Resolve e deixa o React repetir o render e passar do throttle de revelação (300 ms). */
async function settle(resolve: (v: string) => void, value: string) {
  await act(async () => {
    resolve(value);
    await new Promise((r) => setTimeout(r, 350));
  });
}

describe('FreshRegion', () => {
  it('primeira vez: o esqueleto enquanto o conteúdo não chega', async () => {
    let resolve!: (v: string) => void;
    const promise = new Promise<string>((r) => (resolve = r));
    await act(async () => {
      render(
        <FreshRegion regionKey="a" fallback={<p>carregando</p>}>
          <Slow promise={promise} />
        </FreshRegion>,
      );
    });
    expect(screen.getByText('carregando')).toBeInTheDocument();
    await settle(resolve, 'Pendente');
    expect(screen.getByText('Pendente')).toBeInTheDocument();
  });

  it('resposta nova (outra chave): mostra o conteúdo anterior, não o esqueleto', async () => {
    const view = (key: string, node: React.ReactNode) => (
      <Suspense fallback={<p>raiz</p>}>
        <FreshRegion regionKey={key} fallback={<p>carregando</p>}>
          {node}
        </FreshRegion>
      </Suspense>
    );
    const { rerender } = render(view('a', <p>Pendente</p>));
    expect(screen.getByText('Pendente')).toBeInTheDocument();

    let resolve!: (v: string) => void;
    const promise = new Promise<string>((r) => (resolve = r));
    await act(async () => rerender(view('b', <Slow promise={promise} />)));
    expect(screen.getByText('Pendente')).toBeInTheDocument();
    expect(screen.queryByText('carregando')).toBeNull();

    await settle(resolve, 'Confirmada');
    expect(screen.getByText('Confirmada')).toBeInTheDocument();
    expect(screen.queryByText('Pendente')).toBeNull();
  });
});
