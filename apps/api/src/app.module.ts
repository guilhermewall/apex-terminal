import { Module } from '@nestjs/common';
import { DatabaseModule } from './infra/database/database.module';
import { EnvModule } from './infra/env/env.module';
import { EventsModule } from './infra/events/events.module';
import { HttpModule } from './infra/http/http.module';
import { LoggingModule } from './infra/logging/logging.module';
import { TimeModule } from './infra/time/time.module';
import { HealthModule } from './modules/health/health.module';
import { IdentityModule } from './modules/identity/interfaces/http/identity.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { ReservationsModule } from './modules/reservations/interfaces/http/reservations.module';
import { SlotsModule } from './modules/slots/interfaces/http/slots.module';

@Module({
  imports: [
    EnvModule,
    LoggingModule,
    DatabaseModule,
    EventsModule,
    TimeModule,
    HttpModule,
    HealthModule,
    IdentityModule,
    SlotsModule,
    ReservationsModule,
    RealtimeModule,
  ],
})
export class AppModule {}
