/** Valor que confirma um reset deliberado em produção. */
export const SEED_CONFIRM_VALUE = 'apex-reset';

/**
 * O seed TRUNCA as tabelas de domínio. Em desenvolvimento e teste isso é o objetivo; em produção
 * só roda com confirmação explícita (`SEED_CONFIRM=apex-reset`), para um `pnpm db:seed` apontado
 * para o banco errado nunca apagar dados por acidente.
 */
export function assertSeedAllowed(env: Record<string, string | undefined>): void {
  if (env.NODE_ENV !== 'production') return;
  if (env.SEED_CONFIRM === SEED_CONFIRM_VALUE) return;
  throw new Error(
    [
      'Seed recusado: NODE_ENV=production.',
      'O seed APAGA os dados de domínio (usuários, recursos, slots e reservas) e recria tudo.',
      `Para resetar este banco de propósito, rode de novo com SEED_CONFIRM=${SEED_CONFIRM_VALUE}.`,
    ].join('\n'),
  );
}
