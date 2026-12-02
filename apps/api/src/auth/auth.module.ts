import { Logger, Module, type OnModuleInit, Inject } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { APP_CONFIG } from '../config/config.module';
import { type AppConfig } from '../config/env';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { TOKEN_VERIFIER, createTokenVerifier } from './token-verifier';

@Module({
  controllers: [AuthController],
  providers: [
    { provide: TOKEN_VERIFIER, inject: [APP_CONFIG], useFactory: createTokenVerifier },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AuthModule implements OnModuleInit {
  private readonly logger = new Logger('Auth');

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  onModuleInit(): void {
    if (this.config.auth.mode === 'dev') {
      this.logger.warn(
        'AUTH_MODE=dev: requests with the token "dev" act as the local developer. Never use outside local development.',
      );
    }
  }
}
