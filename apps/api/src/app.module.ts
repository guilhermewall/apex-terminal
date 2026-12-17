import { Module } from '@nestjs/common';
import { EnvModule } from './infra/env/env.module';
import { LoggingModule } from './infra/logging/logging.module';

@Module({
  imports: [EnvModule, LoggingModule],
})
export class AppModule {}
