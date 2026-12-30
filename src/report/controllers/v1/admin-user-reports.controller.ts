import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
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
import { SiteModeratorV1Guard } from '@shared/guards/site-moderator-v1.guard';
import {
  ValidationErrorResponseDto,
  V1ErrorResponseDto,
  V1SuspendedResponseDto,
} from '@shared/swagger/error-response.dto';
import { GetAdminUserReportsRequestDtoV1 } from 'src/report/dtos/requests/v1/get-admin-user-reports-request.dto';
import { AdminUserReportsResponseDtoV1 } from 'src/report/dtos/responses/v1/admin-user-report-response.dto';
import { AdminUserReportsResponseV1 } from 'src/report/interfaces/report';
import { AdminReportServiceV1 } from 'src/report/services/v1/admin-report.service';

@AuthV1()
@UseGuards(SiteModeratorV1Guard)
@ApiExtraModels(V1ErrorResponseDto, V1SuspendedResponseDto)
@Controller({ path: 'admin/users/:id/reports', version: '1' })
export class AdminUserReportsControllerV1 {
  constructor(private readonly adminReportService: AdminReportServiceV1) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'User id.' })
  @ApiOkResponse({
    type: AdminUserReportsResponseDtoV1,
    description:
      'A page of the reports about the user and the reports they wrote, same shape as `GET /admin/reports`. ' +
      'Newest first (ties by id); deleted reports are left out. A page past the end is an empty list.',
  })
  @ApiBadRequestResponse({
    type: ValidationErrorResponseDto,
    description:
      'Invalid query, same rules as `GET /admin/reports`. `errors[].path[0]` names the field.',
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
      'No user with this id, or it was deleted; or the admin behind the `accessToken` no longer exists ' +
      '(code `USER_NOT_FOUND`, "User not found").',
  })
  async getAdminReportsByUserId(
    @Param('id') id: string,
    @Query() query: GetAdminUserReportsRequestDtoV1,
  ): Promise<AdminUserReportsResponseV1> {
    return await this.adminReportService.getAdminReportsByUserId(id, query);
  }
}
