import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ENV_VALUES, EnvService } from './env.service';
import { loadEnv } from './load-env';

@Global()
@Module({
  imports: [
    // O .env é carregado em main.ts (loadDotenvFile) antes do Nest; aqui só validamos.
    ConfigModule.forRoot({ ignoreEnvFile: true, validate: loadEnv }),
  ],
  providers: [{ provide: ENV_VALUES, useFactory: () => loadEnv(process.env) }, EnvService],
  exports: [EnvService],
})
export class EnvModule {}
