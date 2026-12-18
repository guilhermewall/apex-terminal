import type { ResourceResponse } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import {
  closeHref,
  compactCapacity,
  dotWindow,
  locationLine,
  mosaicTiles,
  photosLabel,
  usageText,
} from './gallery';

const resource = (over: Partial<ResourceResponse>): ResourceResponse => ({
  id: 'r',
  slug: 'r',
  name: 'Sala VIP Aurora',
  type: 'VIP_LOUNGE',
  capacity: 12,
  capacityLabel: null,
  location: 'Terminal 1, piso superior',
  description: '',
  amenities: [],
  coverImage: '/c.webp',
  gallery: [],
  ...over,
});

describe('closeHref', () => {
  it('volta para a Home com a busca de origem, na seção de recursos', () => {
    expect(closeHref('2026-12-18', 4)).toBe('/?data=2026-12-18&pessoas=4#recursos');
  });
});

describe('usageText', () => {
  it('sala VIP com capacidade: o texto literal do protótipo', () => {
    expect(usageText(resource({}))).toBe(
      'Uso exclusivo da sala para até 12 pessoas, contando o passageiro.',
    );
  });

  it('gate: a mesma frase, falando do gate', () => {
    expect(usageText(resource({ type: 'GATE', name: 'Gate E1', capacity: 16 }))).toBe(
      'Uso exclusivo do gate para até 16 pessoas, contando o passageiro.',
    );
  });

  it('capacidade de 1: singular', () => {
    expect(usageText(resource({ capacity: 1 }))).toBe(
      'Uso exclusivo da sala para até 1 pessoa, contando o passageiro.',
    );
  });

  it('hangar: a capacidade em aeronaves (capacityLabel)', () => {
    expect(
      usageText(resource({ type: 'HANGAR', capacity: null, capacityLabel: '1 aeronave' })),
    ).toBe('Uso exclusivo do hangar: 1 aeronave por vez.');
  });

  it('serviço: não conta pessoas', () => {
    expect(usageText(resource({ type: 'FUEL', capacity: null }))).toBe(
      'Serviço agendado por horário. Serviços não contam pessoas.',
    );
  });
});

describe('compactCapacity (chip do celular)', () => {
  it('"Até 12" com capacidade; o rótulo do hangar; nada para serviço', () => {
    expect(compactCapacity(resource({}))).toBe('Até 12');
    expect(compactCapacity(resource({ capacity: null, capacityLabel: '1 aeronave' }))).toBe(
      '1 aeronave',
    );
    expect(compactCapacity(resource({ capacity: null }))).toBeNull();
  });
});

describe('locationLine', () => {
  it('tipo e localização, como "Sala VIP, Terminal E, piso 2"', () => {
    expect(locationLine(resource({}))).toBe('Sala VIP, Terminal 1, piso superior');
    expect(locationLine(resource({ type: 'HANGAR', location: 'Pátio sul' }))).toBe(
      'Hangar, Pátio sul',
    );
  });
});

describe('photosLabel', () => {
  it('"Fotos da Sala VIP Aurora"; outros tipos com "de"', () => {
    expect(photosLabel(resource({}))).toBe('Fotos da Sala VIP Aurora');
    expect(photosLabel(resource({ type: 'GATE', name: 'Gate E1' }))).toBe('Fotos de Gate E1');
  });
});

describe('mosaicTiles', () => {
  const area = (tiles: { cols: number; rows: number }[]) =>
    tiles.reduce((sum, tile) => sum + tile.cols * tile.rows, 0);

  it('5 ou mais fotos: 1 grande (2×2) e 4 pequenas, como no protótipo', () => {
    expect(mosaicTiles(8)).toEqual([
      { cols: 2, rows: 2 },
      { cols: 1, rows: 1 },
      { cols: 1, rows: 1 },
      { cols: 1, rows: 1 },
      { cols: 1, rows: 1 },
    ]);
  });

  it.each([1, 2, 3, 4, 5, 6, 8, 12])(
    '%i fotos: no máximo 5 peças, que cobrem a grade 4×2 inteira (sem buracos)',
    (n) => {
      const tiles = mosaicTiles(n);
      expect(tiles).toHaveLength(Math.min(n, 5));
      expect(area(tiles)).toBe(8);
    },
  );

  it('2 fotos (serviços): as duas, lado a lado', () => {
    expect(mosaicTiles(2)).toEqual([
      { cols: 2, rows: 2 },
      { cols: 2, rows: 2 },
    ]);
  });

  it('nenhuma foto: nenhuma peça', () => {
    expect(mosaicTiles(0)).toEqual([]);
  });
});

describe('dotWindow (pontos do carrossel, no máximo 5)', () => {
  it('até 5 fotos: um ponto por foto, o ativo é o atual', () => {
    expect(dotWindow(0, 3)).toEqual({ count: 3, active: 0 });
    expect(dotWindow(4, 5)).toEqual({ count: 5, active: 4 });
  });

  it('mais de 5: 5 pontos, e a janela acompanha a foto atual', () => {
    expect(dotWindow(0, 8)).toEqual({ count: 5, active: 0 });
    expect(dotWindow(2, 8)).toEqual({ count: 5, active: 2 });
    expect(dotWindow(5, 8)).toEqual({ count: 5, active: 2 });
    expect(dotWindow(7, 8)).toEqual({ count: 5, active: 4 });
  });
});
