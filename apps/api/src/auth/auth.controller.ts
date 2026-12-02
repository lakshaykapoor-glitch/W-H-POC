import { Controller, Get, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { type AuthConfig } from '@wh/contracts';
import { APP_CONFIG } from '../config/config.module';
import { type AppConfig } from '../config/env';
import { Public } from './decorators';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  /** Values the SPA needs to start sign-in (API_DOCUMENTATION §6.1). No secrets. */
  @Public()
  @Get('config')
  getConfig(): AuthConfig {
    const auth = this.config.auth;
    if (auth.mode === 'dev') {
      return { mode: 'dev', tenantId: null, clientId: null, apiScope: null, authority: null };
    }
    return {
      mode: 'entra',
      tenantId: auth.tenantId,
      clientId: auth.spaClientId,
      apiScope: auth.apiScope,
      authority: `https://login.microsoftonline.com/${auth.tenantId}`,
    };
  }
}
