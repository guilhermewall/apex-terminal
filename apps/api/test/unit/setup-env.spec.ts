import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

/** Contrato do scripts/setup-env.mjs (JS puro na raiz, fora do tsconfig da API). */
interface SetupEnv {
  renderEnvFromExample(
    example: string,
    generate?: (key: string) => string,
    dbPort?: number,
  ): { content: string; generated: string[] };
  readDbPort(rootEnv: string | undefined, processEnv: Record<string, string | undefined>): number;
  mergeMissingKeys(
    example: string,
    existing: string,
    generate?: (key: string) => string,
  ): { content: string; added: string[] };
  renderWebEnv(
    example: string,
    apiEnv: string,
    generate?: (key: string) => string,
  ): { content: string; generated: string[]; copied: string[] };
  webGenerator(apiEnv: string, generate?: (key: string) => string): (key: string) => string;
  findSharedSecretMismatches(webEnv: string, apiEnv: string): string[];
  mergeWebEnv(
    example: string,
    existing: string,
    apiEnv: string,
    generate?: (key: string) => string,
  ): { content: string; added: string[]; generated: string[] };
  divergenceWarning(generatedKeys: string[], webPath?: string): string | null;
}

let setup: SetupEnv;

beforeAll(async () => {
  const url = pathToFileURL(join(__dirname, '../../../../scripts/setup-env.mjs')).href;
  setup = (await import(/* @vite-ignore */ url)) as SetupEnv;
});

const fakeGenerate = (key: string) => `gerado-${key}`;

const EXAMPLE = [
  '# Cabeçalho do arquivo.',
  '',
  '# Porta HTTP.',
  'PORT=3333',
  '# Segredo do JWT.',
  'JWT_SECRET=__GENERATE__',
  '# Segredo do BFF.',
  'BFF_SHARED_SECRET=__GENERATE__',
  '# Limites de auth.',
  'AUTH_RATE_LIMIT=10',
  'AUTH_RATE_TTL_SECONDS=60',
  '',
].join('\n');

describe('setup-env', () => {
  it('cria o .env novo trocando __GENERATE__ e listando as chaves geradas', () => {
    const { content, generated } = setup.renderEnvFromExample(EXAMPLE, fakeGenerate);

    expect(content).toContain('JWT_SECRET=gerado-JWT_SECRET');
    expect(content).toContain('BFF_SHARED_SECRET=gerado-BFF_SHARED_SECRET');
    expect(content).toContain('PORT=3333');
    expect(content).not.toContain('__GENERATE__');
    expect(generated).toEqual(['JWT_SECRET', 'BFF_SHARED_SECRET']);
  });

  it('grava a porta do banco (APEX_DB_PORT) nas URLs do .env novo', () => {
    const example =
      'DATABASE_URL=postgresql://apex:apex@localhost:5433/apex\nDIRECT_URL=postgresql://apex:apex@localhost:5433/apex\nPORT=3333\n';

    const { content } = setup.renderEnvFromExample(example, fakeGenerate, 5434);

    expect(content).toContain('DATABASE_URL=postgresql://apex:apex@localhost:5434/apex');
    expect(content).toContain('DIRECT_URL=postgresql://apex:apex@localhost:5434/apex');
    expect(content).toContain('PORT=3333');
  });

  it('lê APEX_DB_PORT do .env da raiz ou do ambiente, com 5433 de padrão', () => {
    expect(setup.readDbPort(undefined, {})).toBe(5433);
    expect(setup.readDbPort('APEX_DB_PORT=5434\n', {})).toBe(5434);
    expect(setup.readDbPort('APEX_DB_PORT=5434', { APEX_DB_PORT: '5435' })).toBe(5435);
    expect(() => setup.readDbPort('APEX_DB_PORT=abc', {})).toThrow(/APEX_DB_PORT/);
  });

  it('acrescenta só as chaves que faltam, sem tocar nos valores existentes', () => {
    const existing = ['PORT=4000', 'JWT_SECRET=segredo-antigo', ''].join('\n');

    const { content, added } = setup.mergeMissingKeys(EXAMPLE, existing, fakeGenerate);

    expect(added).toEqual(['BFF_SHARED_SECRET', 'AUTH_RATE_LIMIT', 'AUTH_RATE_TTL_SECONDS']);
    expect(content.startsWith(existing)).toBe(true);
    expect(content).toContain('PORT=4000');
    expect(content).toContain('JWT_SECRET=segredo-antigo');
    expect(content).toContain('BFF_SHARED_SECRET=gerado-BFF_SHARED_SECRET');
    expect(content).toContain('# Segredo do BFF.');
    expect(content).toContain('AUTH_RATE_TTL_SECONDS=60');
    expect(content).not.toContain('__GENERATE__');
  });

  it('não mexe em nada quando o .env já tem todas as chaves (idempotente)', () => {
    const complete = setup.renderEnvFromExample(EXAMPLE, fakeGenerate).content;

    const { content, added } = setup.mergeMissingKeys(EXAMPLE, complete, fakeGenerate);

    expect(added).toEqual([]);
    expect(content).toBe(complete);
  });

  it('trata chave presente mas vazia como existente (valor do usuário)', () => {
    const { content, added } = setup.mergeMissingKeys(
      EXAMPLE,
      'PORT=\nJWT_SECRET=x\n',
      fakeGenerate,
    );

    expect(added).not.toContain('PORT');
    expect(content).toContain('PORT=\n');
  });

  it('acrescenta uma quebra de linha quando o .env não termina com uma', () => {
    const { content } = setup.mergeMissingKeys(EXAMPLE, 'PORT=4000', fakeGenerate);

    expect(content.startsWith('PORT=4000\n')).toBe(true);
  });

  describe('apps/web', () => {
    const WEB_EXAMPLE = [
      '# URL da API.',
      'API_URL=http://localhost:3333',
      '# Segredo do JWT (igual ao da API).',
      'JWT_SECRET=__GENERATE__',
      '# Segredo do BFF (igual ao da API).',
      'BFF_SHARED_SECRET=__GENERATE__',
      '# URL do web.',
      'WEB_URL=http://localhost:3000',
      '',
    ].join('\n');
    const API_ENV = ['PORT=3333', 'JWT_SECRET=jwt-da-api', 'BFF_SHARED_SECRET=bff-da-api', ''].join(
      '\n',
    );

    it('cria o .env do web copiando JWT_SECRET e BFF_SHARED_SECRET do .env da API', () => {
      const { content, generated, copied } = setup.renderWebEnv(WEB_EXAMPLE, API_ENV, fakeGenerate);

      expect(content).toContain('JWT_SECRET=jwt-da-api');
      expect(content).toContain('BFF_SHARED_SECRET=bff-da-api');
      expect(content).toContain('WEB_URL=http://localhost:3000');
      expect(content).not.toContain('__GENERATE__');
      expect(content).not.toContain('gerado-');
      expect(copied).toEqual(['JWT_SECRET', 'BFF_SHARED_SECRET']);
      expect(generated).toEqual([]);
    });

    it('copia também o REVALIDATE_SECRET da API para o web', () => {
      const example = `${WEB_EXAMPLE}# Revalidação.\nREVALIDATE_SECRET=__GENERATE__\n`;
      const { content, copied, generated } = setup.renderWebEnv(
        example,
        `${API_ENV}REVALIDATE_SECRET=revalidate-da-api\n`,
        fakeGenerate,
      );

      expect(content).toContain('REVALIDATE_SECRET=revalidate-da-api');
      expect(copied).toContain('REVALIDATE_SECRET');
      expect(generated).toEqual([]);
      expect(
        setup.findSharedSecretMismatches('REVALIDATE_SECRET=outro\n', 'REVALIDATE_SECRET=a\n'),
      ).toEqual(['REVALIDATE_SECRET']);
    });

    it('deriva API_URL da PORT do .env da API (3333 quando ela não define)', () => {
      const custom = setup.renderWebEnv(WEB_EXAMPLE, 'PORT=4010\nJWT_SECRET=a\n', fakeGenerate);
      const standard = setup.renderWebEnv(WEB_EXAMPLE, 'JWT_SECRET=a\n', fakeGenerate);

      expect(custom.content).toContain('API_URL=http://localhost:4010');
      expect(standard.content).toContain('API_URL=http://localhost:3333');
    });

    it('gera o segredo só quando a API não tem o dele (e avisa que foi gerado)', () => {
      const { content, generated, copied } = setup.renderWebEnv(
        WEB_EXAMPLE,
        'PORT=3333\nJWT_SECRET=jwt-da-api\n',
        fakeGenerate,
      );

      expect(content).toContain('JWT_SECRET=jwt-da-api');
      expect(content).toContain('BFF_SHARED_SECRET=gerado-BFF_SHARED_SECRET');
      expect(copied).toEqual(['JWT_SECRET']);
      expect(generated).toEqual(['BFF_SHARED_SECRET']);
    });

    it('ignora a chave da API ainda em __GENERATE__ ou vazia', () => {
      const { content } = setup.renderWebEnv(
        WEB_EXAMPLE,
        'JWT_SECRET=__GENERATE__\nBFF_SHARED_SECRET=\n',
        fakeGenerate,
      );

      expect(content).toContain('JWT_SECRET=gerado-JWT_SECRET');
      expect(content).toContain('BFF_SHARED_SECRET=gerado-BFF_SHARED_SECRET');
    });

    it('acrescenta chaves novas a um .env do web existente usando os valores da API', () => {
      const existing = 'API_URL=http://localhost:3333\nWEB_URL=http://localhost:3000\n';

      const { content, added } = setup.mergeMissingKeys(
        WEB_EXAMPLE,
        existing,
        setup.webGenerator(API_ENV, fakeGenerate),
      );

      expect(added).toEqual(['JWT_SECRET', 'BFF_SHARED_SECRET']);
      expect(content).toContain('JWT_SECRET=jwt-da-api');
      expect(content).toContain('BFF_SHARED_SECRET=bff-da-api');
    });

    it('aponta o segredo do web que difere do da API, sem calar quando é igual', () => {
      const webEnv = 'JWT_SECRET=outro-valor\nBFF_SHARED_SECRET=bff-da-api\nWEB_URL=x\n';

      expect(setup.findSharedSecretMismatches(webEnv, API_ENV)).toEqual(['JWT_SECRET']);
      expect(setup.findSharedSecretMismatches(API_ENV, API_ENV)).toEqual([]);
    });

    it('não acusa diferença quando o web ou a API ainda não têm o valor', () => {
      expect(setup.findSharedSecretMismatches('WEB_URL=x\n', API_ENV)).toEqual([]);
      expect(setup.findSharedSecretMismatches('JWT_SECRET=a\n', 'PORT=3333\n')).toEqual([]);
    });

    it('numa fusão, API_URL novo usa a PORT da API (igual à criação)', () => {
      const existing = 'JWT_SECRET=x\nBFF_SHARED_SECRET=y\nWEB_URL=http://localhost:3000\n';

      const { content, added } = setup.mergeWebEnv(
        WEB_EXAMPLE,
        existing,
        'PORT=4010\nJWT_SECRET=x\n',
        fakeGenerate,
      );

      expect(added).toEqual(['API_URL']);
      expect(content).toContain('API_URL=http://localhost:4010');
      expect(content).not.toContain('localhost:3333');
    });

    it('numa fusão, não mexe em API_URL que o usuário já tem', () => {
      const existing = 'API_URL=http://api.interna:9000\n';

      const { content } = setup.mergeWebEnv(WEB_EXAMPLE, existing, 'PORT=4010\n', fakeGenerate);

      expect(content).toContain('API_URL=http://api.interna:9000');
      expect(content).not.toContain('localhost:4010');
    });

    it('numa fusão, informa os segredos que tiveram de ser gerados por falta na API', () => {
      const { generated } = setup.mergeWebEnv(
        WEB_EXAMPLE,
        'API_URL=http://localhost:3333\n',
        'PORT=3333\nJWT_SECRET=jwt-da-api\n',
        fakeGenerate,
      );

      expect(generated).toEqual(['BFF_SHARED_SECRET']);
    });

    it('avisa que web e API vão divergir quando um segredo foi gerado, e como corrigir', () => {
      const warning = setup.divergenceWarning(['BFF_SHARED_SECRET'], 'apps/web/.env');

      expect(warning).toContain('BFF_SHARED_SECRET');
      expect(warning).toContain('diferente');
      expect(warning).toMatch(/pnpm setup/);
      expect(warning).toContain('apps/web/.env');
    });

    it('não avisa nada quando todos os segredos vieram da API', () => {
      expect(setup.divergenceWarning([], 'apps/web/.env')).toBeNull();
    });
  });
});
