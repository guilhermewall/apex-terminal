import { addDays, saoPauloInstant } from '@/core/time/sao-paulo-day';
import { makeSeedSlot, type SeedSlot } from './slots';
import type { SeedUser } from './users';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

type UserKey = SeedUser['key'];

/** Uma transição do ciclo de vida, aplicada pelo agregado (que valida as regras de tempo). */
export type Step =
  | { kind: 'confirm'; by: UserKey; at: Date }
  | { kind: 'checkIn'; by: UserKey; at: Date }
  | { kind: 'complete'; by: UserKey; at: Date }
  | { kind: 'cancel'; by: UserKey; at: Date; reason: string }
  /** R12: o sistema cancela a PENDING que perdeu o slot para `winnerCode`. */
  | { kind: 'conflict'; winnerCode: string; at: Date };

export interface ReservationScenario {
  code: string;
  resourceSlug: string;
  /** Início do slot (a janela vem da grade ou dos slots extras de cenário). */
  startsAt: Date;
  createdBy: UserKey;
  createdAt: Date;
  passenger: { fullName: string; document: string; email: string; aircraftRegistration?: string };
  partySize: number | null;
  notes?: string;
  steps: Step[];
}

export interface Scenarios {
  /** Slots fora da grade (relativos ao "agora"). */
  extraSlots: SeedSlot[];
  reservations: ReservationScenario[];
}

/** Passageiros de exemplo; todos os CPFs são válidos (passam no dígito verificador). */
const PEOPLE = {
  carlos: {
    fullName: 'Carlos Mendonça',
    document: '52998224725',
    email: 'carlos.mendonca@example.com',
  },
  beatriz: {
    fullName: 'Beatriz Nogueira',
    document: '11144477735',
    email: 'beatriz.nogueira@example.com',
  },
  fernando: {
    fullName: 'Fernando Albuquerque',
    document: '12345678909',
    email: 'fernando.albuquerque@example.com',
  },
  juliana: {
    fullName: 'Juliana Prates',
    document: '16899535009',
    email: 'juliana.prates@example.com',
  },
  tomas: {
    fullName: 'Tomás Villar',
    document: '93541134780',
    email: 'tomas.villar@example.com',
  },
  helga: { fullName: 'Helga Brandt', document: 'YC4821937', email: 'helga.brandt@example.com' },
  renata: {
    fullName: 'Renata Quintela',
    document: '39053344705',
    email: 'renata.quintela@example.com',
  },
  otavio: {
    fullName: 'Otávio Lacerda',
    document: '71428793860',
    email: 'otavio.lacerda@example.com',
  },
  sofia: {
    fullName: 'Sofia Marangoni',
    document: '08256890070',
    email: 'sofia.marangoni@example.com',
  },
  diego: { fullName: 'Diego Ferrer', document: '45317828791', email: 'diego.ferrer@example.com' },
  paula: {
    fullName: 'Paula Siqueira',
    document: '63548251064',
    email: 'paula.siqueira@example.com',
  },
  marcos: {
    fullName: 'Marcos Tavares',
    document: '29537196798',
    email: 'marcos.tavares@example.com',
  },
  livia: { fullName: 'Lívia Calado', document: '81732450617', email: 'livia.calado@example.com' },
  edgar: {
    fullName: 'Edgar Pimentel',
    document: '57309826400',
    email: 'edgar.pimentel@example.com',
  },
};

/**
 * Cenários de demonstração, relativos a `now` e a `today` (D, dia civil de Brasília).
 *
 * Cada reserva é descrita pelo caminho que percorreu; o seed o reproduz no agregado, então as
 * regras (janela de 4h, de check-in, ocupação única) valem e o histórico sai coerente. Os
 * momentos das transições são sempre anteriores a `now`.
 */
export function buildScenarios(now: Date, today: string): Scenarios {
  const at = (offset: number, hour: number, minute = 0) =>
    saoPauloInstant(addDays(today, offset), hour, minute);
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const from = (base: Date, ms: number) => new Date(base.getTime() + ms);

  // Slots que não estão na grade: começam em instantes relativos ao agora.
  const soon = makeSeedSlot(
    'gate-e1',
    new Date(now.getTime() + 2 * HOUR + 40 * MIN),
    new Date(now.getTime() + 3 * HOUR + 40 * MIN),
  );
  const inProgress = makeSeedSlot(
    'gate-e2',
    new Date(now.getTime() - 30 * MIN),
    new Date(now.getTime() + 90 * MIN),
  );

  const reservations: ReservationScenario[] = [
    // --- Três PENDING disputando a Sala VIP Aurora em D+1 15:00 (nada confirmado ainda). ---
    {
      code: 'APX-AUR2',
      resourceSlug: 'sala-vip-aurora',
      startsAt: at(1, 15),
      createdBy: 'agent',
      createdAt: ago(6 * HOUR),
      passenger: { ...PEOPLE.carlos, aircraftRegistration: 'PR-MND' },
      partySize: 8,
      notes: 'Reunião de diretoria antes do embarque.',
      steps: [],
    },
    {
      code: 'APX-AUR3',
      resourceSlug: 'sala-vip-aurora',
      startsAt: at(1, 15),
      createdBy: 'agent2',
      createdAt: ago(3 * HOUR),
      passenger: PEOPLE.beatriz,
      partySize: 5,
      steps: [],
    },
    {
      code: 'APX-AUR4',
      resourceSlug: 'sala-vip-aurora',
      startsAt: at(1, 15),
      createdBy: 'admin',
      createdAt: ago(90 * MIN),
      passenger: { ...PEOPLE.fernando, aircraftRegistration: 'PP-FAB' },
      partySize: 10,
      notes: 'Comitiva com intérprete.',
      steps: [],
    },

    // --- CONFIRMED começando em now+2h40: já dentro das 4h, o cancelamento está bloqueado. ---
    {
      code: 'APX-CNF2',
      resourceSlug: 'gate-e1',
      startsAt: soon.startsAt,
      createdBy: 'agent',
      createdAt: ago(DAY),
      passenger: { ...PEOPLE.juliana, aircraftRegistration: 'PR-JUL' },
      partySize: 6,
      steps: [{ kind: 'confirm', by: 'admin', at: ago(20 * HOUR) }],
    },

    // --- CHECKED_IN em andamento: o slot começou há 30 min e termina em 1h30. ---
    {
      code: 'APX-GATE',
      resourceSlug: 'gate-e2',
      startsAt: inProgress.startsAt,
      createdBy: 'agent2',
      createdAt: ago(2 * DAY),
      passenger: { ...PEOPLE.tomas, aircraftRegistration: 'PT-TVL' },
      partySize: 12,
      steps: [
        { kind: 'confirm', by: 'admin', at: ago(DAY) },
        { kind: 'checkIn', by: 'agent', at: ago(25 * MIN) },
      ],
    },

    // --- Futuras de apoio: confirmadas (cancelamento ainda permitido) e pendentes. ---
    {
      code: 'APX-FUT2',
      resourceSlug: 'gate-e4',
      startsAt: at(2, 11),
      createdBy: 'agent',
      createdAt: ago(DAY),
      passenger: PEOPLE.helga,
      partySize: 4,
      steps: [{ kind: 'confirm', by: 'admin', at: ago(HOUR) }],
    },
    {
      code: 'APX-HNG2',
      resourceSlug: 'hangar-5',
      startsAt: at(2, 10),
      createdBy: 'agent2',
      createdAt: ago(2 * DAY),
      passenger: { ...PEOPLE.renata, aircraftRegistration: 'PT-RNQ' },
      partySize: null,
      notes: 'Pernoite com manutenção leve.',
      steps: [{ kind: 'confirm', by: 'admin', at: ago(5 * HOUR) }],
    },
    {
      code: 'APX-FUT3',
      resourceSlug: 'catering-de-bordo',
      startsAt: at(3, 10),
      createdBy: 'agent2',
      createdAt: ago(4 * HOUR),
      passenger: { ...PEOPLE.otavio, aircraftRegistration: 'PR-OTL' },
      partySize: null,
      notes: 'Menu executivo para 8 pessoas, sem glúten.',
      steps: [],
    },
    {
      code: 'APX-HDL2',
      resourceSlug: 'handling',
      startsAt: at(1, 11, 30),
      createdBy: 'agent',
      createdAt: ago(2 * HOUR),
      passenger: { ...PEOPLE.sofia, aircraftRegistration: 'PS-SMG' },
      partySize: null,
      steps: [],
    },

    // --- COMPLETED no passado, com o caminho completo. ---
    {
      code: 'APX-DNE2',
      resourceSlug: 'sala-vip-boreal',
      startsAt: at(-1, 13),
      createdBy: 'agent',
      createdAt: from(at(-1, 13), -2 * DAY),
      passenger: PEOPLE.diego,
      partySize: 4,
      steps: [
        { kind: 'confirm', by: 'admin', at: from(at(-1, 13), -DAY) },
        { kind: 'checkIn', by: 'agent', at: from(at(-1, 13), -10 * MIN) },
        { kind: 'complete', by: 'agent', at: from(at(-1, 14), 5 * MIN) },
      ],
    },
    {
      code: 'APX-DNE3',
      resourceSlug: 'hangar-3',
      startsAt: at(-2, 10),
      createdBy: 'agent2',
      createdAt: from(at(-2, 10), -3 * DAY),
      passenger: { ...PEOPLE.paula, aircraftRegistration: 'PR-HNG' },
      partySize: null,
      steps: [
        { kind: 'confirm', by: 'admin', at: from(at(-2, 10), -2 * DAY) },
        { kind: 'checkIn', by: 'agent2', at: from(at(-2, 10), -90 * MIN) },
        { kind: 'complete', by: 'agent2', at: from(at(-2, 12), 10 * MIN) },
      ],
    },
    // R12 num slot passado: DNE4 ficou com o slot; CFL2 (PENDING) foi cancelada pelo sistema.
    {
      code: 'APX-DNE4',
      resourceSlug: 'sala-vip-austral',
      startsAt: at(-2, 17),
      createdBy: 'agent',
      createdAt: from(at(-2, 17), -DAY),
      passenger: PEOPLE.marcos,
      partySize: 14,
      steps: [
        { kind: 'confirm', by: 'admin', at: from(at(-2, 17), -6 * HOUR) },
        { kind: 'checkIn', by: 'agent', at: from(at(-2, 17), -5 * MIN) },
        { kind: 'complete', by: 'agent', at: at(-2, 18) },
      ],
    },
    {
      code: 'APX-CFL2',
      resourceSlug: 'sala-vip-austral',
      startsAt: at(-2, 17),
      createdBy: 'agent2',
      createdAt: from(at(-2, 17), -DAY + HOUR),
      passenger: PEOPLE.livia,
      partySize: 9,
      steps: [{ kind: 'conflict', winnerCode: 'APX-DNE4', at: from(at(-2, 17), -6 * HOUR) }],
    },

    // --- CANCELLED por usuários, dentro da janela de 4h. ---
    {
      code: 'APX-CNL2',
      resourceSlug: 'gate-e4',
      startsAt: at(-1, 9),
      createdBy: 'agent',
      createdAt: from(at(-1, 9), -2 * DAY),
      passenger: PEOPLE.edgar,
      partySize: 7,
      steps: [
        {
          kind: 'cancel',
          by: 'agent',
          at: from(at(-1, 9), -DAY),
          reason: 'Voo adiado pelo operador.',
        },
      ],
    },
    {
      code: 'APX-CNL3',
      resourceSlug: 'hangar-1',
      startsAt: at(-2, 14),
      createdBy: 'agent2',
      createdAt: from(at(-2, 14), -3 * DAY),
      passenger: { ...PEOPLE.carlos, aircraftRegistration: 'PR-MND' },
      partySize: null,
      steps: [
        { kind: 'confirm', by: 'admin', at: from(at(-2, 14), -2 * DAY) },
        {
          kind: 'cancel',
          by: 'admin',
          at: from(at(-2, 14), -8 * HOUR),
          reason: 'Aeronave em manutenção não programada.',
        },
      ],
    },

    // --- PENDING expirada: ninguém confirmou e o slot já passou. ---
    {
      code: 'APX-EXP2',
      resourceSlug: 'abastecimento-jet-a1',
      startsAt: at(-1, 10),
      createdBy: 'agent2',
      createdAt: from(at(-1, 10), -DAY - 4 * HOUR),
      passenger: { ...PEOPLE.beatriz, aircraftRegistration: 'PR-BTZ' },
      partySize: null,
      steps: [],
    },
  ];

  return { extraSlots: [soon, inProgress], reservations };
}
