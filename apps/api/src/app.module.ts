import { Module } from '@nestjs/common';
import { DatabaseModule } from './infra/database/database.module';
import { EnvModule } from './infra/env/env.module';
import { EventsModule } from './infra/events/events.module';
import { HttpModule } from './infra/http/http.module';
import { LoggingModule } from './infra/logging/logging.module';
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [EnvModule, LoggingModule, DatabaseModule, EventsModule, HttpModule, HealthModule],
})
export class AppModule {}
