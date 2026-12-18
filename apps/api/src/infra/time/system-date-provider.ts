import { Injectable } from '@nestjs/common';
import { DateProvider } from '@/core/ports/date-provider';

/** Relógio real. Os testes de domínio usam FakeDateProvider; só a infra enxerga este. */
@Injectable()
export class SystemDateProvider extends DateProvider {
  now(): Date {
    return new Date();
  }
}
