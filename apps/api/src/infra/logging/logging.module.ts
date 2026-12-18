import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { EnvService } from '../env/env.service';
import { LOG_REDACT_PATHS, resolveRequestId, serializeRequest } from './logging-options';

@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [EnvService],
      useFactory: (env: EnvService) => ({
        pinoHttp: {
          level: env.get('LOG_LEVEL'),
          genReqId: resolveRequestId,
          // pino-pretty só em desenvolvimento; teste e produção emitem JSON puro.
          transport:
            env.get('NODE_ENV') === 'development'
              ? { target: 'pino-pretty', options: { singleLine: true, colorize: true } }
              : undefined,
          redact: LOG_REDACT_PATHS,
          serializers: { req: serializeRequest },
        },
      }),
    }),
  ],
})
export class LoggingModule {}
