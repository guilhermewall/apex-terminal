import { Module } from '@nestjs/common';
import { DatabaseModule } from './infra/database/database.module';
import { EnvModule } from './infra/env/env.module';
import { LoggingModule } from './infra/logging/logging.module';
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [EnvModule, LoggingModule, DatabaseModule, HealthModule],
})
export class AppModule {}
