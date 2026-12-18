import { describe, expect, it } from 'vitest';
import { initialsOf, roleLabel } from './user-identity';

describe('initialsOf', () => {
  it('primeira letra do primeiro e do último nome, em maiúsculas', () => {
    expect(initialsOf('Marina Alves')).toBe('MA');
    expect(initialsOf('paulo de souza reis')).toBe('PR');
    expect(initialsOf('  Lia  ')).toBe('L');
    expect(initialsOf('Érica Ômega')).toBe('ÉÔ');
  });

  it('nome vazio vira "?"', () => {
    expect(initialsOf('   ')).toBe('?');
  });
});

describe('roleLabel', () => {
  it('rótulos do protótipo', () => {
    expect(roleLabel('AGENT')).toBe('Agente');
    expect(roleLabel('ADMIN')).toBe('Admin');
    expect(roleLabel('VIEWER')).toBe('Leitura');
  });
});
