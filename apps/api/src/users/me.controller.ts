import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { type Me } from '@wh/contracts';
import { CurrentPrincipal } from '../auth/decorators';
import { type Principal } from '../auth/principal';
import { UsersService } from './users.service';

@ApiTags('Authentication')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  constructor(private readonly users: UsersService) {}

  /** Current user, roles and capabilities (API_DOCUMENTATION §6.1). */
  @Get()
  async me(@CurrentPrincipal() principal: Principal): Promise<Me> {
    const user = await this.users.syncFromPrincipal(principal);
    return this.users.toMe(user);
  }
}
