import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { AuthV1 } from '@shared/decorators/auth-v1.decorator';
import { SiteAdminV1Guard } from '@shared/guards/site-admin-v1.guard';
import { GetAdminUsersRequestDtoV1 } from 'src/user/dtos/requests/v1/get-admin-users-request.dto';
import { GetAdminUsersResponseDtoV1 } from 'src/user/dtos/responses/v1/get-admin-users-response.dto';
import { AdminUsersResponseV1 } from 'src/user/interfaces/user';
import { AdminUserServiceV1 } from 'src/user/services/v1/admin-user.service';

@AuthV1()
@Controller({ path: 'admin/users', version: '1' })
export class AdminUserControllerV1 {
  constructor(private readonly adminUserService: AdminUserServiceV1) {}

  @Get()
  @UseGuards(SiteAdminV1Guard)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: GetAdminUsersResponseDtoV1 })
  async getAdminUsers(
    @Query() query: GetAdminUsersRequestDtoV1,
  ): Promise<AdminUsersResponseV1> {
    return await this.adminUserService.getAdminUsers(query);
  }
}
