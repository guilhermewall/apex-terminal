'use client';

import { usePathname } from 'next/navigation';

/**
 * O caminho pedido, para o canhoto das telas de erro ("Procurado", "Pedido"). Client porque o
 * not-found e o error boundary não recebem o URL no servidor.
 */
export function CurrentPath({ prefix = '' }: { prefix?: string }) {
  return (
    <>
      {prefix}
      {usePathname()}
    </>
  );
}
