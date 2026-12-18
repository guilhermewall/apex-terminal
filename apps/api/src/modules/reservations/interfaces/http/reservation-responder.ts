import { Injectable } from '@nestjs/common';
import { DateProvider } from '@/core/ports/date-provider';
import type { Actor } from '@/core/types/actor';
import { unwrap } from '@/infra/http/domain-error-http.exception';
import { GetReservationByIdUseCase } from '@/modules/reservations/domain/reservation/application/use-cases/get-reservation-by-id.use-case';
import { ReservationPresenter } from './presenters/reservation.presenter';

/**
 * Os use cases de mutação devolvem só a entidade; a resposta HTTP precisa de slot, recurso e nome
 * de quem criou. Este serviço relê o read model depois do commit e aplica a máscara do viewer.
 */
@Injectable()
export class ReservationResponder {
  constructor(
    private readonly getReservation: GetReservationByIdUseCase,
    private readonly dates: DateProvider,
  ) {}

  async respond(actor: Actor, reservationId: string) {
    const { details } = unwrap(await this.getReservation.execute({ actor, id: reservationId }));
    return ReservationPresenter.toHttp(details, actor, this.dates.now());
  }
}
