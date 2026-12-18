import {
  ErrorCode,
  type RealtimeEvent,
  realtimeEventSchema,
  realtimeStreamQuery,
} from '@apex/contracts';
import {
  type BeforeApplicationShutdown,
  Controller,
  Get,
  Inject,
  Query,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { DateProvider } from '@/core/ports/date-provider';
import { ApiDomainErrors, ApiZodEventStream, ApiZodQuery } from '@/infra/http/api-zod.decorators';
import { UnauthenticatedError } from '@/infra/http/auth/auth-errors';
import { Public } from '@/infra/http/auth/public.decorator';
import { DomainErrorHttpException } from '@/infra/http/domain-error-http.exception';
import { RealtimeTicketsStore } from '@/modules/identity/domain/user/application/repositories/realtime-tickets.store';
import { InMemoryRealtimeHub } from '../../infra/in-memory-realtime-hub';
import { TooManyStreamsError } from './event-stream.errors';

export const REALTIME_STREAM_OPTIONS = Symbol('REALTIME_STREAM_OPTIONS');

export interface RealtimeStreamOptions {
  /** Vida máxima do stream (ACCESS_TOKEN_TTL_SECONDS): quem saiu para de receber até lá. */
  maxLifetimeMs: number;
  /** Intervalo do comentário `: ping`, que mantém proxies e o navegador com a conexão viva. */
  heartbeatMs: number;
  /** Espera que o `EventSource` usa antes de reconectar sozinho. */
  retryMs: number;
}

const STREAM_DESCRIPTION = [
  'Stream SSE. Primeiro `retry: 3000`; cada evento é `data: <json>` com o schema abaixo;',
  '`: ping` a cada 25 s; na vida máxima (ACCESS_TOKEN_TTL_SECONDS), `event: expired` e o',
  'stream fecha. O ticket é de uso único: peça outro em `POST /events/ticket` para reconectar.',
].join(' ');

/**
 * `GET /events/stream?ticket=`: o navegador abre um `EventSource` direto na API (spec §5). A
 * autenticação é o ticket de uso único, por isso a rota é @Public e fica fora do rate limit de
 * login (que é opt-in por rota). Usa a resposta crua do Express para controlar headers,
 * comentários e o fechamento; os erros saem antes de qualquer escrita, pelo filtro global.
 */
@ApiTags('events')
@Public()
@Controller('events')
export class EventStreamController implements BeforeApplicationShutdown {
  /** Fecha cada stream aberto; usado no desligamento para o servidor HTTP não esperar por eles. */
  private readonly openStreams = new Set<() => void>();

  constructor(
    private readonly tickets: RealtimeTicketsStore,
    private readonly hub: InMemoryRealtimeHub,
    private readonly dates: DateProvider,
    @Inject(REALTIME_STREAM_OPTIONS) private readonly options: RealtimeStreamOptions,
  ) {}

  @Get('stream')
  @ApiZodQuery(realtimeStreamQuery)
  @ApiZodEventStream(realtimeEventSchema, STREAM_DESCRIPTION)
  @ApiDomainErrors(ErrorCode.UNAUTHENTICATED, ErrorCode.TOO_MANY_STREAMS)
  async handle(@Query() query: unknown, @Res() res: Response): Promise<void> {
    const parsed = realtimeStreamQuery.safeParse(query);
    const ticket = parsed.success ? parsed.data.ticket : undefined;
    const owner = ticket ? await this.tickets.consume(ticket, this.dates.now()) : null;
    if (!owner) throw new DomainErrorHttpException(new UnauthenticatedError());

    let closed = false;
    const write = (chunk: string) => {
      if (!closed) res.write(chunk);
    };
    const unsubscribe = this.hub.subscribe(owner.id, (event: RealtimeEvent) => {
      // Reparse: só os campos do contrato saem, mesmo que um publicador mande mais.
      write(`data: ${JSON.stringify(realtimeEventSchema.parse(event))}\n\n`);
    });
    if (!unsubscribe) throw new DomainErrorHttpException(new TooManyStreamsError());

    const heartbeat = setInterval(() => write(': ping\n\n'), this.options.heartbeatMs);
    const lifetime = setTimeout(() => {
      write('event: expired\ndata: {}\n\n');
      close();
    }, this.options.maxLifetimeMs);

    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      clearTimeout(lifetime);
      unsubscribe();
      this.openStreams.delete(close);
    };
    function close() {
      cleanup();
      if (!res.writableEnded) res.end();
    }
    this.openStreams.add(close);
    res.on('close', cleanup);
    // Sem ouvinte, um 'error' na resposta (EPIPE, socket quebrado) derrubaria o processo.
    res.on('error', cleanup);

    // O cliente pode ter desistido enquanto o ticket era trocado: o `close` já passou.
    if (res.destroyed) {
      cleanup();
      return;
    }

    res.status(200);
    res.setHeader('content-type', 'text/event-stream');
    res.setHeader('cache-control', 'no-cache, no-transform');
    res.setHeader('connection', 'keep-alive');
    res.setHeader('x-accel-buffering', 'no');
    res.flushHeaders();
    write(`retry: ${this.options.retryMs}\n\n`);
  }

  beforeApplicationShutdown(): void {
    for (const close of [...this.openStreams]) close();
  }
}
