'use client';

import { useRouter } from 'next/navigation';
import type { ButtonHTMLAttributes } from 'react';

/**
 * Botão do mapa que só reescreve a URL (bloco, hora vazia, "Ver", cartão e chip do celular): o
 * estado do admin vive em `?date=&slot=` / `?date=&resource=&start=&end=`, e a página (Server
 * Component) lê de novo e decide o painel. `push` (cada seleção entra no histórico, o "voltar"
 * desfaz) e `scroll: false` (o mapa não pula para o topo). O resto da marcação vem do servidor.
 */
export function PushButton({
  href,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'type'> & { href: string }) {
  const router = useRouter();
  return <button type="button" {...props} onClick={() => router.push(href, { scroll: false })} />;
}
