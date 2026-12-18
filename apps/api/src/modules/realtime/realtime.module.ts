import { Module } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { EnvService } from '@/infra/env/env.service';
import { IdentityModule } from '@/modules/identity/interfaces/http/identity.module';
import { RealtimePublisher } from './domain/realtime-publisher';
import { RealtimeEventSubscribers } from './infra/events/realtime-event-subscribers';
import { InMemoryRealtimeHub } from './infra/in-memory-realtime-hub';
import {
  EventStreamController,
  REALTIME_STREAM_OPTIONS,
  type RealtimeStreamOptions,
} from './interfaces/http/event-stream.controller';

/** Heartbeat e `retry:` são valores fixos do tempo real; a vida máxima acompanha o access token. */
const HEARTBEAT_MS = 25_000;
const RETRY_MS = 3_000;

/**
 * Tempo real (SSE). O hub é instância única do processo (spec §9): o mesmo objeto é a porta
 * `RealtimePublisher` (quem publica) e o hub em que o controller inscreve cada stream.
 */
@Module({
  imports: [IdentityModule],
  controllers: [EventStreamController],
  providers: [
    {
      provide: InMemoryRealtimeHub,
      inject: [PinoLogger],
      useFactory: (logger: PinoLogger) => {
        logger.setContext(InMemoryRealtimeHub.name);
        return new InMemoryRealtimeHub({
          onListenerError: (err) => logger.warn({ err }, 'Falha ao entregar evento de tempo real'),
        });
      },
    },
    { provide: RealtimePublisher, useExisting: InMemoryRealtimeHub },
    // Publica no hub os eventos `reservation.*` e `slot.*` pós-commit (onModuleInit).
    RealtimeEventSubscribers,
    {
      provide: REALTIME_STREAM_OPTIONS,
      inject: [EnvService],
      useFactory: (env: EnvService): RealtimeStreamOptions => ({
        maxLifetimeMs: env.get('ACCESS_TOKEN_TTL_SECONDS') * 1000,
        heartbeatMs: HEARTBEAT_MS,
        retryMs: RETRY_MS,
      }),
    },
  ],
  exports: [RealtimePublisher],
})
export class RealtimeModule {}
