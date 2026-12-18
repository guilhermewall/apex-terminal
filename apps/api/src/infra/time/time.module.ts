import { Global, Module } from '@nestjs/common';
import { DateProvider } from '@/core/ports/date-provider';
import { SystemDateProvider } from './system-date-provider';

@Global()
@Module({
  providers: [{ provide: DateProvider, useClass: SystemDateProvider }],
  exports: [DateProvider],
})
export class TimeModule {}
