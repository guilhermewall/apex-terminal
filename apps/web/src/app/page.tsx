import Link from 'next/link';
import { Logo } from '@/components/brand/logo';

// Página provisória: a Home pública chega no Plano 3; o fluxo de login, na Tarefa 5 deste plano.
export default function PlaceholderPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-navy px-6 text-white">
      <Logo variant="light" size="lg" />
      <Link
        href="/login"
        className="inline-flex min-h-11 items-center rounded-button bg-white px-6 font-medium text-navy hover:bg-tint"
      >
        Entrar
      </Link>
    </main>
  );
}
