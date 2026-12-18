import { Geist, Geist_Mono } from 'next/font/google';

/** Geist e Geist Mono (design-tokens: Geist em tudo, Mono só em códigos). Root layout e global-error. */
export const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });
export const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
});

export const fontVariables = `${geist.variable} ${geistMono.variable}`;
