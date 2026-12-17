import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { EnvService } from '../env/env.service';

/** `open` vira false ao fim da transação: continuações que herdam o contexto não reutilizam um tx morto. */
export type TransactionHolder = { tx: Prisma.TransactionClient; open: boolean };

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  /** Transação ativa do contexto assíncrono corrente; preenchida pelo PrismaTransactionManager. */
  readonly transactionContext = new AsyncLocalStorage<TransactionHolder>();

  /**
   * O PrismaClient devolve um Proxy do construtor, e getters recebem o alvo cru (sem os modelos)
   * como `this`. Guardar `this` aqui, quando ele ainda é o Proxy, faz `client` devolver o cliente
   * completo fora de transações.
   */
  private readonly self: PrismaClient = this;

  constructor(env: EnvService) {
    super({ datasources: { db: { url: env.get('DATABASE_URL') } } });
  }

  /**
   * Cliente que os repositórios devem usar: o `tx` da transação em andamento, se houver,
   * ou o próprio cliente. Assim o mesmo repositório serve dentro e fora de `run`.
   */
  get client(): Prisma.TransactionClient {
    return this.activeTransaction() ?? this.self;
  }

  /** Transação aberta no contexto corrente, ignorando as já encerradas. */
  activeTransaction(): Prisma.TransactionClient | undefined {
    const holder = this.transactionContext.getStore();
    return holder?.open ? holder.tx : undefined;
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
