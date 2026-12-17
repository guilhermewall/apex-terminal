import { DateProvider } from '../../src/core/ports/date-provider';

export class FakeDateProvider extends DateProvider {
  constructor(private current: Date = new Date('2026-12-17T12:00:00.000Z')) {
    super();
  }

  now(): Date {
    return new Date(this.current);
  }

  set(date: Date): void {
    this.current = new Date(date);
  }

  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}
