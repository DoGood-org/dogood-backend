import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { AuthV1 } from '@shared/decorators/auth-v1.decorator';
import { SiteAdminV1Guard } from '@shared/guards/site-admin-v1.guard';
import {
  ValidationErrorResponseDto,
  V1ErrorResponseDto,
  V1SuspendedResponseDto,
} from '@shared/swagger/error-response.dto';
import { GetAdminUsersRequestDtoV1 } from 'src/user/dtos/requests/v1/get-admin-users-request.dto';
import { GetAdminUsersResponseDtoV1 } from 'src/user/dtos/responses/v1/get-admin-users-response.dto';
import { AdminUsersResponseV1 } from 'src/user/interfaces/user';
import { AdminUserServiceV1 } from 'src/user/services/v1/admin-user.service';

@AuthV1()
@ApiExtraModels(V1ErrorResponseDto, V1SuspendedResponseDto)
@Controller({ path: 'admin/users', version: '1' })
export class AdminUserControllerV1 {
  constructor(private readonly adminUserService: AdminUserServiceV1) {}

  @Get()
  @UseGuards(SiteAdminV1Guard)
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
      'Not a site admin (code `FORBIDDEN`, "Forbidden: Admin access required"), ' +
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
}
