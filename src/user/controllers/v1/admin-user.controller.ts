import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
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
import { SiteAdminV1Guard } from '@shared/guards/site-admin-v1.guard';
import { SiteModeratorV1Guard } from '@shared/guards/site-moderator-v1.guard';
import {
  ValidationErrorResponseDto,
  V1ErrorResponseDto,
  V1SuspendedResponseDto,
} from '@shared/swagger/error-response.dto';
import { GetAdminUsersRequestDtoV1 } from 'src/user/dtos/requests/v1/get-admin-users-request.dto';
import { UpdateAdminUserRequestDtoV1 } from 'src/user/dtos/requests/v1/update-admin-user-request.dto';
import { DeleteAdminUserResponseDtoV1 } from 'src/user/dtos/responses/v1/delete-admin-user-response.dto';
import { GetAdminUsersResponseDtoV1 } from 'src/user/dtos/responses/v1/get-admin-users-response.dto';
import { UpdateAdminUserResponseDtoV1 } from 'src/user/dtos/responses/v1/update-admin-user-response.dto';
import {
  AdminUserResponseV1,
  AdminUsersResponseV1,
  UserDeletedResponseV1,
} from 'src/user/interfaces/user';
import { AdminUserServiceV1 } from 'src/user/services/v1/admin-user.service';

@AuthV1()
@ApiExtraModels(V1ErrorResponseDto, V1SuspendedResponseDto)
@Controller({ path: 'admin/users', version: '1' })
export class AdminUserControllerV1 {
  constructor(private readonly adminUserService: AdminUserServiceV1) {}

  @Get()
  @UseGuards(SiteModeratorV1Guard)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: GetAdminUsersResponseDtoV1,
    description:
      'A page of users matching every given filter; deleted users are left out. ' +
      '`pagination.total` counts the filtered users. A page past the end is an empty list.',
  })
  @ApiBadRequestResponse({
    type: ValidationErrorResponseDto,
    description:
      'Invalid query: limit outside 1..20, page < 1, unknown role / status / sort / sortDirection, ' +
      'a registration date that is not ISO, an empty name / email. ' +
      '`errors[].path[0]` names the field.',
  })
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
      'Not a site moderator or admin (code `FORBIDDEN`, "Forbidden: Moderator access required"), ' +
      'email not verified (`AUTH_EMAIL_NOT_VERIFIED`), or the account is banned ' +
      '(`USER_WAS_BANNED` with `bannedUser`; the auth cookies are cleared).',
  })
  @ApiNotFoundResponse({
    type: V1ErrorResponseDto,
    description:
      'The `accessToken` is valid but its user no longer exists or was deleted ' +
      '(code `USER_NOT_FOUND`, "User not found").',
  })
  async getAdminUsers(
    @Query() query: GetAdminUsersRequestDtoV1,
  ): Promise<AdminUsersResponseV1> {
    return await this.adminUserService.getAdminUsers(query);
  }

  @Patch(':id')
  @UseGuards(SiteAdminV1Guard)
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'User id.' })
  @ApiOkResponse({
    type: UpdateAdminUserResponseDtoV1,
    description:
      'The user with the new role, in the same shape as an item of `GET /admin/users`. ' +
      'The role applies from the next request of that user, without a new login.',
  })
  @ApiBadRequestResponse({
    type: ValidationErrorResponseDto,
    description:
      'Invalid body: `role` missing or not one of `ADMIN`, `MODERATOR`, `SUPPORT`, `USER`.',
  })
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
      'The id is the admin\'s own (code `FORBIDDEN`, "You cannot change your own role"), ' +
      'not a site admin, moderators included (code `FORBIDDEN`, "Forbidden: Admin access required"), ' +
      'email not verified (`AUTH_EMAIL_NOT_VERIFIED`), or the account is banned ' +
      '(`USER_WAS_BANNED` with `bannedUser`; the auth cookies are cleared).',
  })
  @ApiNotFoundResponse({
    type: V1ErrorResponseDto,
    description:
      'No user with this id, or it was deleted; or the admin behind the `accessToken` no longer exists ' +
      '(code `USER_NOT_FOUND`, "User not found").',
  })
  async updateAdminUserRole(
    @Param('id') id: string,
    @User('id') adminId: string,
    @Body() body: UpdateAdminUserRequestDtoV1,
  ): Promise<AdminUserResponseV1> {
    return await this.adminUserService.updateAdminUserRole(id, adminId, body);
  }

  @Delete(':id')
  @UseGuards(SiteModeratorV1Guard)
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'User id.' })
  @ApiOkResponse({
    type: DeleteAdminUserResponseDtoV1,
    description:
      'The user is soft-deleted together with the tasks they host, and all their sessions are ended. ' +
      'The email stays taken.',
  })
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
      'The id is the caller\'s own (code `FORBIDDEN`, "You cannot delete your own account"), ' +
      'a moderator deletes an admin or another moderator (code `FORBIDDEN`, "Only an admin can delete an admin or a moderator"), ' +
      'not a site moderator or admin (code `FORBIDDEN`, "Forbidden: Moderator access required"), ' +
      'email not verified (`AUTH_EMAIL_NOT_VERIFIED`), or the account is banned ' +
      '(`USER_WAS_BANNED` with `bannedUser`; the auth cookies are cleared).',
  })
  @ApiNotFoundResponse({
    type: V1ErrorResponseDto,
    description:
      'No user with this id, or already deleted; or the admin behind the `accessToken` no longer exists ' +
      '(code `USER_NOT_FOUND`, "User not found").',
  })
  async deleteAdminUser(
    @Param('id') id: string,
    @User() actor: AuthUser,
  ): Promise<UserDeletedResponseV1> {
    return await this.adminUserService.deleteAdminUser(id, actor);
  }
}
