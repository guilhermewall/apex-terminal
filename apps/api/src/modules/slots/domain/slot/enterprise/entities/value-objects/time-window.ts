import { type Either, left, right } from '@/core/either';
import { InvalidTimeWindowError } from './errors/invalid-time-window.error';

/** Janela de tempo semiaberta [startsAt, endsAt): terminar às 16:00 não conflita com começar às 16:00. */
export class TimeWindow {
  private constructor(
    private readonly _startsAt: Date,
    private readonly _endsAt: Date,
  ) {}

  /** Cópia: mutar a Date devolvida não altera a janela. */
  get startsAt(): Date {
    return new Date(this._startsAt);
  }

  get endsAt(): Date {
    return new Date(this._endsAt);
  }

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

  /**
   * Reidratação a partir da persistência: não revalida. O banco já garante `endsAt > startsAt`
   * (CHECK slot_window_valid), então reconstruir uma linha nunca deve ser recusado.
   */
  static restore(startsAt: Date, endsAt: Date): TimeWindow {
    return new TimeWindow(new Date(startsAt), new Date(endsAt));
  }

  overlaps(other: TimeWindow): boolean {
    return this._startsAt < other._endsAt && other._startsAt < this._endsAt;
  }

  get durationMs(): number {
    return this._endsAt.getTime() - this._startsAt.getTime();
  }
}
