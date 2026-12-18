import { describe, expect, it } from 'vitest';
import type { PublicResourceCard, ResourceGroup } from './availability';
import {
  galleryHref,
  GROUP_DESCRIPTION,
  GROUP_TITLE,
  mobileGroupNote,
  mobileUpdatedText,
  nextDayText,
  noTimesText,
  overCapacityText,
  resultsDayText,
  resultTitle,
  serviceSummary,
  splitTimes,
} from './results';

const card = (
  over: Partial<PublicResourceCard['resource']> = {},
  rest: Partial<Omit<PublicResourceCard, 'resource'>> = {},
): PublicResourceCard => ({
  resource: {
    id: 'r',
    slug: 'r',
    name: 'R',
    type: 'VIP_LOUNGE',
    capacity: 12,
    capacityLabel: null,
    location: 'Terminal E, piso 2',
    description: '',
    amenities: [],
    coverImage: '/x.webp',
    gallery: [],
    ...over,
  },
  photo: { src: null, alt: 'R' },
  overCapacity: false,
  times: [],
  nextDay: null,
  ...rest,
});
const times = (...list: string[]) => list.map((time, i) => ({ slotId: `s${i}`, time }));

describe('resultTitle (Home.dc.html e MobileHome.dc.html, LABEL)', () => {
  it('desktop: rótulo do tipo e pessoas no singular ou plural', () => {
    expect(resultTitle('ALL', 2, 'desktop')).toBe('Recursos livres para 2 pessoas');
    expect(resultTitle('VIP', 1, 'desktop')).toBe('Salas VIP livres para 1 pessoa');
    expect(resultTitle('GATE', 16, 'desktop')).toBe('Gates livres para 16 pessoas');
    expect(resultTitle('HANGAR', 2, 'desktop')).toBe('Hangares livres para 2 pessoas');
    expect(resultTitle('SERV', 2, 'desktop')).toBe('Serviços de solo livres para 2 pessoas');
  });

  it('celular: "Serviços" no lugar de "Serviços de solo"', () => {
    expect(resultTitle('SERV', 3, 'mobile')).toBe('Serviços livres para 3 pessoas');
    expect(resultTitle('VIP', 2, 'mobile')).toBe('Salas VIP livres para 2 pessoas');
  });
});

describe('textos de dia e hora (São Paulo)', () => {
  it('subtítulo do desktop: "Horários de quinta, 17 de dezembro."', () => {
    expect(resultsDayText('2026-12-17')).toBe('Horários de quinta, 17 de dezembro.');
    expect(resultsDayText('2026-12-19')).toBe('Horários de sábado, 19 de dezembro.');
  });

  it('linha do celular: dia compacto e a hora dos dados em São Paulo', () => {
    // 17:52Z = 14:52 em São Paulo
    expect(mobileUpdatedText('2026-12-17', '2026-12-17T17:52:00.000Z')).toBe(
      'Qui, 17 dez, atualizado às 14:52',
    );
  });

  it('próximo dia livre: "Próximo: 18 dez, 09:00"', () => {
    expect(nextDayText({ date: '2026-12-18', time: '09:00' })).toBe('Próximo: 18 dez, 09:00');
  });

  it('sem horário: "hoje" só quando o dia buscado é hoje', () => {
    expect(noTimesText('2026-12-17', '2026-12-17', 'any')).toBe('Sem horários livres hoje.');
    expect(noTimesText('2026-12-20', '2026-12-17', 'any')).toBe('Sem horários livres neste dia.');
  });

  it('sem horário com período escolhido: fala do período, não do dia', () => {
    expect(noTimesText('2026-12-17', '2026-12-17', 'morning')).toBe(
      'Sem horários livres neste período.',
    );
    expect(noTimesText('2026-12-20', '2026-12-17', 'night')).toBe(
      'Sem horários livres neste período.',
    );
  });
});

describe('cards', () => {
  it('galeria do recurso com o dia e as pessoas da busca', () => {
    expect(galleryHref('sala-vip-aurora', '2026-12-17', 4)).toBe(
      '/resources/sala-vip-aurora?data=2026-12-17&pessoas=4',
    );
  });

  it('até 3 horários; o resto vira "e mais N"', () => {
    expect(splitTimes(times('15:30', '16:00', '17:00', '18:00', '19:00'))).toEqual({
      shown: times('15:30', '16:00', '17:00'),
      more: 'e mais 2',
    });
    expect(splitTimes(times('11:00', '16:30', '18:00'))).toEqual({
      shown: times('11:00', '16:30', '18:00'),
      more: null,
    });
  });

  it('aviso acima da capacidade: "Comporta até N pessoas"', () => {
    expect(overCapacityText(12)).toBe('Comporta até 12 pessoas');
    expect(overCapacityText(1)).toBe('Comporta até 1 pessoa');
  });

  it('linha de serviço do celular: quantos horários e o primeiro', () => {
    expect(serviceSummary(times('15:30', '16:00', '17:00', '18:00', '19:00'))).toBe(
      '5 horários, a partir de 15:30',
    );
    expect(serviceSummary(times('15:00'))).toBe('1 horário, a partir de 15:00');
    expect(serviceSummary([])).toBeNull();
  });
});

describe('grupos', () => {
  it('títulos e descrições literais do protótipo', () => {
    expect(GROUP_TITLE).toEqual({
      VIP: 'Salas VIP',
      GATE: 'Gates',
      HANGAR: 'Hangares',
      SERV: 'Serviços de solo',
    });
    expect(GROUP_DESCRIPTION.VIP).toBe(
      'Espera privativa com acesso direto ao pátio. A capacidade conta o passageiro e os acompanhantes.',
    );
    expect(GROUP_DESCRIPTION.SERV).toBe(
      'Combinados com a sua sala, gate ou hangar. Serviços não contam pessoas.',
    );
  });

  const group = (key: ResourceGroup['key'], resources: PublicResourceCard[]): ResourceGroup => ({
    key,
    resources,
  });

  it('nota do celular: capacidade comum a dois ou mais ("cada") ou a contagem', () => {
    expect(
      mobileGroupNote(group('VIP', [card({ capacity: 12 }), card({ capacity: 6 }), card()])),
    ).toBe('3 salas');
    // Um recurso só: a contagem ("cada" não faz sentido).
    expect(mobileGroupNote(group('VIP', [card({ capacity: 12 })]))).toBe('1 sala');
    expect(mobileGroupNote(group('GATE', [card({ capacity: 16 }), card({ capacity: 16 })]))).toBe(
      'Até 16 pessoas cada',
    );
    expect(mobileGroupNote(group('GATE', [card({ capacity: 16 }), card({ capacity: 10 })]))).toBe(
      '2 gates',
    );
    const hangar = { type: 'HANGAR' as const, capacity: null, capacityLabel: '1 aeronave' };
    expect(mobileGroupNote(group('HANGAR', [card(hangar), card(hangar)]))).toBe('1 aeronave cada');
    expect(mobileGroupNote(group('SERV', [card({ type: 'FUEL', capacity: null })]))).toBe(
      'Não contam pessoas',
    );
  });
});
