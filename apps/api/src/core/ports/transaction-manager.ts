/**
 * Unidade de trabalho. Um `work` que resolve confirma, inclusive quando devolve um `Either` left;
 * só um erro lançado desfaz.
 *
 * Uma violação de constraint do banco aborta a transação do Postgres: os repositórios devem
 * deixar o erro propagar (mapeado para um erro de domínio tipado) e nunca capturá-lo dentro de
 * `run` para devolver um left. O use case converte o erro em left fora do `run`.
 *
 * Nota para os repositórios Prisma: a exclusion constraint (SQLSTATE 23P01) não chega com `code`
 * do Prisma (vem como PrismaClientUnknownRequestError ou erro bruto); detecte pelo nome da
 * constraint (`slot_no_overlap`) ou pelo SQLSTATE na mensagem, e não por `code`.
 */
export abstract class TransactionManager {
  abstract run<T>(work: () => Promise<T>): Promise<T>;
}
