import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { AuthV1 } from '@shared/decorators/auth-v1.decorator';
import { AuthUser, User } from '@shared/decorators/user.decorator';
import { SiteModeratorV1Guard } from '@shared/guards/site-moderator-v1.guard';
import {
  ValidationErrorResponseDto,
  V1ErrorResponseDto,
  V1SuspendedResponseDto,
} from '@shared/swagger/error-response.dto';
import { BanAdminUserRequestDtoV1 } from 'src/user/dtos/requests/v1/ban-admin-user-request.dto';
import { GetAdminUserBansRequestDtoV1 } from 'src/user/dtos/requests/v1/get-admin-user-bans-request.dto';
import {
  BanAdminUserResponseDtoV1,
  GetAdminUserBansResponseDtoV1,
  UnbanAdminUserResponseDtoV1,
} from 'src/user/dtos/responses/v1/admin-user-ban-response.dto';
import {
  AdminUserBannedResponseV1,
  AdminUserBansResponseV1,
  AdminUserResponseV1,
} from 'src/user/interfaces/user';
import { AdminUserBanServiceV1 } from 'src/user/services/v1/admin-user-ban.service';

@AuthV1()
@UseGuards(SiteModeratorV1Guard)
@ApiExtraModels(V1ErrorResponseDto, V1SuspendedResponseDto)
@ApiParam({ name: 'id', description: 'User id.' })
@ApiUnauthorizedResponse({
  type: V1ErrorResponseDto,
  description:
    'No `accessToken` cookie ("Authentication required") or an invalid / expired one ' +
    '("Invalid or expired token"); code `AUTH_REFRESH_TOKEN_INVALID`.',
})
@ApiForbiddenResponse({
  schema: {
    oneOf: [
      { $ref: getSchemaPath(V1ErrorResponseDto) },
      { $ref: getSchemaPath(V1SuspendedResponseDto) },
    ],
  },
  description:
    'Not a site moderator or admin (code `FORBIDDEN`, "Forbidden: Moderator access required"); ' +
    'on ban, the id is the caller\'s own (code `FORBIDDEN`, "You cannot ban your own account"); ' +
    'on ban and unban, a moderator acts on an admin or another moderator (code `FORBIDDEN`, ' +
    '"Only an admin can ban or unban an admin or a moderator"); ' +
    'email not verified (`AUTH_EMAIL_NOT_VERIFIED`), or the account is banned ' +
    '(`USER_WAS_BANNED` with `bannedUser`; the auth cookies are cleared).',
})
@ApiNotFoundResponse({
  type: V1ErrorResponseDto,
  description:
    'No user with this id, or it was deleted; or the admin behind the `accessToken` no longer exists ' +
    '(code `USER_NOT_FOUND`, "User not found").',
})
@Controller({ path: 'admin/users/:id', version: '1' })
export class AdminUserBanControllerV1 {
  constructor(private readonly adminUserBanService: AdminUserBanServiceV1) {}

  @Post('ban')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({
    type: BanAdminUserResponseDtoV1,
    description:
      'The user is banned and all their sessions are ended. A temporary ban is lifted by itself after `banExpiresAt`.',
  })
  @ApiBadRequestResponse({
    type: ValidationErrorResponseDto,
    description:
      'Invalid body: unknown `banType`; `reason` missing, blank, longer than 500 or with HTML; ' +
      '`expiresAt` missing or in the past for `CUSTOM`, or sent with another type. ' +
      '`errors[].path[0]` names the field.',
  })
  @ApiConflictResponse({
    type: V1ErrorResponseDto,
    description:
      'The user already has a ban in force (code `USER_ALREADY_BANNED`, "User is already banned"); unban first to change it.',
  })
  async banAdminUser(
    @Param('id') id: string,
    @User() actor: AuthUser,
    @Body() body: BanAdminUserRequestDtoV1,
  ): Promise<AdminUserBannedResponseV1> {
    return await this.adminUserBanService.banAdminUser(id, actor, body);
  }

  @Delete('ban')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: UnbanAdminUserResponseDtoV1,
    description:
      'The ban is lifted; the user has to log in again. The ban stays in `GET /admin/users/:id/bans`.',
  })
  @ApiConflictResponse({
    type: V1ErrorResponseDto,
    description:
      'The user is not banned (code `USER_NOT_BANNED`, "User is not banned").',
  })
  async unbanAdminUser(
    @Param('id') id: string,
    @User() actor: AuthUser,
  ): Promise<AdminUserResponseV1> {
    return await this.adminUserBanService.unbanAdminUser(id, actor);
  }

  @Get('bans')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: GetAdminUserBansResponseDtoV1,
    description:
      'A page of every ban the user has had, the current one included. Newest first (ties by id). ' +
      'A page past the end is an empty list.',
  })
  @ApiBadRequestResponse({
    type: ValidationErrorResponseDto,
    description:
      'Invalid query: limit outside 1..20 or page < 1. `errors[].path[0]` names the field.',
  })
  async getAdminUserBans(
    @Param('id') id: string,
    @Query() query: GetAdminUserBansRequestDtoV1,
  ): Promise<AdminUserBansResponseV1> {
    return await this.adminUserBanService.getAdminUserBans(id, query);
  }
}
