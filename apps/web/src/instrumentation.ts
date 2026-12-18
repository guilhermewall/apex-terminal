/**
 * Roda uma vez quando o servidor do Next sobe. Valida o ambiente aqui para que um .env ruim
 * derrube o boot com a mensagem legível (como a API), em vez de falhar na primeira requisição.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  const { parseWebEnv } = await import('./env');
  const result = parseWebEnv(process.env);
  if (!result.ok) {
    process.stderr.write(`${result.message}\n`);
    process.exit(1);
  }
}
