import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@/lib/zod-locale';
import { fontVariables } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Apex Terminal', template: '%s · Apex Terminal' },
  description:
    'Reservas de recursos do terminal de aviação executiva: salas VIP, gates e hangares.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={fontVariables}>
      <body>{children}</body>
    </html>
  );
}
