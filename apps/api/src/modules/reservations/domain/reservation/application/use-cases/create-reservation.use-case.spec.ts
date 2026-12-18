import { beforeEach, describe, expect, it } from 'vitest';
import { makeSlot } from '@test/factories/make-slot';
import { makeCode, makeReservation } from '@test/factories/make-reservation';
import { FakeCodeGenerator } from '@test/fakes/fake-code-generator';
import { admin, agent, makeReservationsWorld, viewer } from '@test/support/reservations-world';
import { CreateReservationUseCase } from './create-reservation.use-case';

const passenger = {
  fullName: '  Maria Souza ',
  document: '529.982.247-25',
  email: 'Maria@Example.com',
  aircraftRegistration: 'pr-abc',
};

describe('CreateReservationUseCase', () => {
  let world: ReturnType<typeof makeReservationsWorld>;
  let codes: FakeCodeGenerator;
  let sut: CreateReservationUseCase;

  function build(resource: Parameters<typeof makeReservationsWorld>[0] = {}) {
    world = makeReservationsWorld(resource);
    codes = new FakeCodeGenerator(['APX-K7QM', 'APX-P3RT']);
    sut = new CreateReservationUseCase(
      world.reservations,
      world.slots,
      world.resources,
      codes,
      world.transactions,
      world.domainEvents,
      world.dates,
    );
  }

  const slotId = () => world.slot.id.toString();

  beforeEach(() => build({ name: 'Sala VIP Aurora', type: 'VIP_LOUNGE', capacity: 12 }));

  describe('autorização', () => {
    it('VIEWER recebe ForbiddenActionError', async () => {
      const result = await sut.execute({
        actor: viewer,
        slotId: slotId(),
        partySize: 4,
        passenger,
      });

      expect(result.value).toMatchObject({ code: 'FORBIDDEN_ACTION' });
      expect(world.reservations.items).toHaveLength(0);
    });

    it('vem antes de tudo: VIEWER com slot inexistente e dados inválidos recebe FORBIDDEN_ACTION', async () => {
      const result = await sut.execute({
        actor: viewer,
        slotId: 'nao-existe',
        passenger: { ...passenger, document: 'x', email: 'y' },
      });

      expect(result.value).toMatchObject({ code: 'FORBIDDEN_ACTION' });
      expect(codes.calls).toBe(0);
    });

    it.each([agent, admin])('$role pode criar', async (actor) => {
      const result = await sut.execute({ actor, slotId: slotId(), partySize: 4, passenger });

      expect(result.isRight()).toBe(true);
    });
  });

  describe('ordem das checagens', () => {
    it('documento inválido vence slot inexistente', async () => {
      const result = await sut.execute({
        actor: agent,
        slotId: 'nao-existe',
        partySize: 4,
        passenger: { ...passenger, document: '123' },
      });

      expect(result.value).toMatchObject({ code: 'VALIDATION_ERROR' });
    });

    it('e-mail inválido é recusado', async () => {
      const result = await sut.execute({
        actor: agent,
        slotId: slotId(),
        partySize: 4,
        passenger: { ...passenger, email: 'sem-arroba' },
      });

      expect(result.value).toMatchObject({ code: 'VALIDATION_ERROR' });
    });

    it('nome em branco é recusado', async () => {
      const result = await sut.execute({
        actor: agent,
        slotId: slotId(),
        partySize: 4,
        passenger: { ...passenger, fullName: '   ' },
      });

      expect(result.value).toMatchObject({ code: 'VALIDATION_ERROR' });
    });

    it('partySize fora de 1..50 é recusado, mesmo antes do slot', async () => {
      for (const partySize of [0, 51, 2.5]) {
        const result = await sut.execute({
          actor: agent,
          slotId: 'nao-existe',
          partySize,
          passenger,
        });
        expect(result.value).toMatchObject({ code: 'VALIDATION_ERROR' });
      }
    });

    it('código gerado fora do formato é erro de programação (lança, não vira 422)', async () => {
      codes = new FakeCodeGenerator(['ZZZ']);
      sut = new CreateReservationUseCase(
        world.reservations,
        world.slots,
        world.resources,
        codes,
        world.transactions,
        world.domainEvents,
        world.dates,
      );

      await expect(
        sut.execute({ actor: agent, slotId: slotId(), partySize: 4, passenger }),
      ).rejects.toThrow(/inválido/);
      expect(world.reservations.items).toHaveLength(0);
    });

    it('o gerador de código só é consultado depois de todas as validações', async () => {
      const removed = makeSlot({
        resourceId: world.resource.id,
        deletedAt: new Date('2026-12-17T10:00:00Z'),
      });
      world.slots.items.push(removed);
      const attempt = (id: string, partySize?: number) =>
        sut.execute({ actor: agent, slotId: id, partySize, passenger });

      expect((await attempt('nao-existe', 4)).value).toMatchObject({ code: 'SLOT_NOT_FOUND' });
      expect((await attempt(removed.id.toString(), 4)).value).toMatchObject({
        code: 'SLOT_NOT_AVAILABLE',
      });
      expect((await attempt(slotId())).value).toMatchObject({ code: 'PARTY_SIZE_REQUIRED' });
      expect((await attempt(slotId(), 13)).value).toMatchObject({
        code: 'PARTY_SIZE_EXCEEDS_CAPACITY',
      });
      world.dates.set(new Date('2026-12-18T17:00:00Z'));
      expect((await attempt(slotId(), 4)).value).toMatchObject({ code: 'SLOT_ALREADY_STARTED' });

      expect(codes.calls).toBe(0);
    });

    it('slot inexistente: SLOT_NOT_FOUND', async () => {
      const result = await sut.execute({
        actor: agent,
        slotId: 'nao-existe',
        partySize: 4,
        passenger,
      });

      expect(result.value).toMatchObject({ code: 'SLOT_NOT_FOUND' });
    });

    it('slot removido: SLOT_NOT_AVAILABLE', async () => {
      const removed = makeSlot({
        resourceId: world.resource.id,
        deletedAt: new Date('2026-12-17T10:00:00Z'),
      });
      world.slots.items.push(removed);

      const result = await sut.execute({
        actor: agent,
        slotId: removed.id.toString(),
        partySize: 4,
        passenger,
      });

      expect(result.value).toMatchObject({ code: 'SLOT_NOT_AVAILABLE' });
    });

    it.each(['CONFIRMED', 'CHECKED_IN', 'COMPLETED'] as const)(
      'slot já %s: SLOT_NOT_AVAILABLE',
      async (status) => {
        world.reservations.items.push(
          makeReservation({ slotId: slotId(), status, code: makeCode('APX-EXST') }),
        );

        const result = await sut.execute({
          actor: agent,
          slotId: slotId(),
          partySize: 4,
          passenger,
        });

        expect(result.value).toMatchObject({ code: 'SLOT_NOT_AVAILABLE' });
      },
    );

    it('slot ocupado vence a validação de partySize (checagem do slot vem antes)', async () => {
      world.reservations.items.push(
        makeReservation({ slotId: slotId(), status: 'CONFIRMED', code: makeCode('APX-EXST') }),
      );

      const result = await sut.execute({ actor: agent, slotId: slotId(), passenger });

      expect(result.value).toMatchObject({ code: 'SLOT_NOT_AVAILABLE' });
    });

    it('slot já começado: SLOT_ALREADY_STARTED (vence partySize ausente)', async () => {
      world.dates.set(new Date('2026-12-18T17:00:00Z'));

      const result = await sut.execute({ actor: agent, slotId: slotId(), passenger });

      expect(result.value).toMatchObject({ code: 'SLOT_ALREADY_STARTED' });
    });

    it('slot começa em 1 ms: ainda aceita', async () => {
      world.dates.set(new Date('2026-12-18T16:59:59.999Z'));

      const result = await sut.execute({ actor: agent, slotId: slotId(), partySize: 4, passenger });

      expect(result.isRight()).toBe(true);
    });

    it('recurso do slot inexistente: RESOURCE_NOT_FOUND', async () => {
      world.resources.items.length = 0;

      const result = await sut.execute({ actor: agent, slotId: slotId(), partySize: 4, passenger });

      expect(result.value).toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
    });
  });

  describe('partySize e capacidade', () => {
    it('exige partySize em recurso com capacidade', async () => {
      const result = await sut.execute({ actor: agent, slotId: slotId(), passenger });

      expect(result.value).toMatchObject({ code: 'PARTY_SIZE_REQUIRED' });
    });

    it('recusa partySize acima da capacidade com a mensagem do recurso', async () => {
      const result = await sut.execute({
        actor: agent,
        slotId: slotId(),
        partySize: 13,
        passenger,
      });

      expect(result.value).toMatchObject({
        code: 'PARTY_SIZE_EXCEEDS_CAPACITY',
        message: 'Sala VIP Aurora recebe até 12 pessoas.',
      });
    });

    it('aceita partySize igual à capacidade', async () => {
      const result = await sut.execute({
        actor: agent,
        slotId: slotId(),
        partySize: 12,
        passenger,
      });

      expect(result.isRight()).toBe(true);
    });

    it('grava partySize null para hangar, mesmo se enviado', async () => {
      build({ name: 'Hangar 3', type: 'HANGAR', capacity: null });

      const sent = await sut.execute({ actor: agent, slotId: slotId(), partySize: 7, passenger });
      const omitted = await sut.execute({
        actor: agent,
        slotId: slotId(),
        passenger: { ...passenger, email: 'outro@example.com' },
      });

      expect(sent.isRight() && sent.value.reservation.partySize).toBeNull();
      expect(omitted.isRight()).toBe(true);
    });
  });

  describe('sucesso', () => {
    it('cria PENDING normalizada, persiste e usa o ator como criador', async () => {
      const result = await sut.execute({
        actor: agent,
        slotId: slotId(),
        partySize: 4,
        passenger,
        notes: '  Chegada pelo portão B ',
      });

      expect(result.isRight()).toBe(true);
      const { reservation } = result.value as { reservation: (typeof world.reservations.items)[0] };
      expect(world.reservations.items).toEqual([reservation]);
      expect(reservation).toMatchObject({
        status: 'PENDING',
        slotId: slotId(),
        createdBy: 'agent-1',
        notes: 'Chegada pelo portão B',
        createdAt: world.dates.now(),
      });
      expect(reservation.code.value).toBe('APX-K7QM');
      expect(reservation.partySize?.value).toBe(4);
      expect(reservation.passenger).toMatchObject({
        fullName: 'Maria Souza',
        aircraftRegistration: 'PR-ABC',
      });
      expect(reservation.passenger.document.value).toBe('52998224725');
      expect(reservation.passenger.email.value).toBe('maria@example.com');
    });

    it('notas em branco viram null', async () => {
      const result = await sut.execute({
        actor: agent,
        slotId: slotId(),
        partySize: 4,
        passenger,
        notes: '   ',
      });

      expect(result.isRight() && result.value.reservation.notes).toBeNull();
    });

    it('permite dois pedidos PENDING no mesmo slot', async () => {
      codes = new FakeCodeGenerator(['APX-K7QM', 'APX-P3RT']);
      sut = new CreateReservationUseCase(
        world.reservations,
        world.slots,
        world.resources,
        codes,
        world.transactions,
        world.domainEvents,
        world.dates,
      );

      const first = await sut.execute({ actor: agent, slotId: slotId(), partySize: 4, passenger });
      const second = await sut.execute({ actor: admin, slotId: slotId(), partySize: 2, passenger });

      expect(first.isRight()).toBe(true);
      expect(second.isRight()).toBe(true);
      expect(world.reservations.items.map((r) => r.status)).toEqual(['PENDING', 'PENDING']);
    });
  });

  describe('código único (R14)', () => {
    it('pula um código já existente e usa o próximo', async () => {
      codes = new FakeCodeGenerator(['APX-K7QM', 'APX-P3RT']);
      sut = new CreateReservationUseCase(
        world.reservations,
        world.slots,
        world.resources,
        codes,
        world.transactions,
        world.domainEvents,
        world.dates,
      );
      world.reservations.items.push(makeReservation({ slotId: 'outro-slot' }));

      const result = await sut.execute({ actor: agent, slotId: slotId(), partySize: 4, passenger });

      expect(result.isRight() && result.value.reservation.code.value).toBe('APX-P3RT');
      expect(codes.calls).toBe(2);
    });

    it('lança Error (não é erro de domínio) quando as 3 tentativas colidem', async () => {
      codes = new FakeCodeGenerator(['APX-K7QM']);
      sut = new CreateReservationUseCase(
        world.reservations,
        world.slots,
        world.resources,
        codes,
        world.transactions,
        world.domainEvents,
        world.dates,
      );
      world.reservations.items.push(makeReservation({ slotId: 'outro-slot' }));

      await expect(
        sut.execute({ actor: agent, slotId: slotId(), partySize: 4, passenger }),
      ).rejects.toThrow(/3 tentativas/);
      expect(codes.calls).toBe(3);
      expect(world.reservations.items).toHaveLength(1);
    });
  });

  describe('eventos', () => {
    it('dispara reservation.created pré-commit (repositório) e pós-commit (use case), uma vez cada', async () => {
      const created = world.spy('reservation.created');

      const result = await sut.execute({ actor: agent, slotId: slotId(), partySize: 4, passenger });

      expect(result.isRight()).toBe(true);
      expect(created).toEqual({ pre: 1, post: 1 });
      expect(result.isRight() && result.value.reservation.domainEvents).toHaveLength(0);
    });

    it('não dispara nada em caso de erro', async () => {
      const created = world.spy('reservation.created');

      await sut.execute({ actor: agent, slotId: slotId(), passenger });
      await sut.execute({ actor: viewer, slotId: slotId(), partySize: 4, passenger });

      expect(created).toEqual({ pre: 0, post: 0 });
    });
  });
});
