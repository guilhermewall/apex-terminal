import { type Either, left, right } from '../../../../../../../core/either';
import { InvalidTimeWindowError } from '../../../application/use-cases/errors/invalid-time-window.error';

/** Janela de tempo semiaberta [startsAt, endsAt): terminar às 16:00 não conflita com começar às 16:00. */
export class TimeWindow {
  private constructor(
    readonly startsAt: Date,
    readonly endsAt: Date,
  ) {}

  static create(startsAt: Date, endsAt: Date): Either<InvalidTimeWindowError, TimeWindow> {
    if (
      Number.isNaN(startsAt.getTime()) ||
      Number.isNaN(endsAt.getTime()) ||
      endsAt.getTime() <= startsAt.getTime()
    ) {
      return left(new InvalidTimeWindowError());
    }
    return right(new TimeWindow(new Date(startsAt), new Date(endsAt)));
  }

  overlaps(other: TimeWindow): boolean {
    return this.startsAt < other.endsAt && other.startsAt < this.endsAt;
  }

  get durationMs(): number {
    return this.endsAt.getTime() - this.startsAt.getTime();
  }
}
