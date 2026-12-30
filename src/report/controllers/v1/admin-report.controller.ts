import {
  Body,
  Controller,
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
import { SiteModeratorV1Guard } from '@shared/guards/site-moderator-v1.guard';
import {
  ValidationErrorResponseDto,
  V1ErrorResponseDto,
  V1SuspendedResponseDto,
} from '@shared/swagger/error-response.dto';
import { GetAdminUserReportsRequestDtoV1 } from 'src/report/dtos/requests/v1/get-admin-user-reports-request.dto';
import { UpdateUserReportStatusRequestDtoV1 } from 'src/report/dtos/requests/v1/update-user-report-status-request.dto';
import {
  AdminUserReportsResponseDtoV1,
  GetAdminUserReportResponseDtoV1,
  UpdateAdminUserReportStatusResponseDtoV1,
} from 'src/report/dtos/responses/v1/admin-user-report-response.dto';
import {
  AdminUserReportResponseV1,
  AdminUserReportsResponseV1,
} from 'src/report/interfaces/report';
import { AdminReportServiceV1 } from 'src/report/services/v1/admin-report.service';

const UNAUTHORIZED_DESCRIPTION =
  'No `accessToken` cookie ("Authentication required") or an invalid / expired one ' +
  '("Invalid or expired token"); code `AUTH_REFRESH_TOKEN_INVALID`.';
const FORBIDDEN_DESCRIPTION =
  'Not a site moderator or admin (code `FORBIDDEN`, "Forbidden: Moderator access required"), ' +
  'email not verified (`AUTH_EMAIL_NOT_VERIFIED`), or the account is banned ' +
  '(`USER_WAS_BANNED` with `bannedUser`; the auth cookies are cleared).';
const ADMIN_NOT_FOUND_DESCRIPTION =
  'The `accessToken` is valid but its user no longer exists or was deleted ' +
  '(code `USER_NOT_FOUND`, "User not found").';
const REPORT_NOT_FOUND_DESCRIPTION =
  'No report with this id, or it was deleted (code `USER_REPORT_NOT_FOUND`, "Report not found"); ' +
  'or the admin behind the `accessToken` no longer exists (code `USER_NOT_FOUND`).';

@AuthV1()
@UseGuards(SiteModeratorV1Guard)
@ApiExtraModels(V1ErrorResponseDto, V1SuspendedResponseDto)
@ApiUnauthorizedResponse({
  type: V1ErrorResponseDto,
  description: UNAUTHORIZED_DESCRIPTION,
})
@ApiForbiddenResponse({
  schema: {
    oneOf: [
      { $ref: getSchemaPath(V1ErrorResponseDto) },
      { $ref: getSchemaPath(V1SuspendedResponseDto) },
    ],
  },
  description: FORBIDDEN_DESCRIPTION,
})
@Controller({ path: 'admin/reports', version: '1' })
export class AdminReportControllerV1 {
  constructor(private readonly adminReportService: AdminReportServiceV1) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: AdminUserReportsResponseDtoV1,
    description:
      'A page of reports, newest first (ties by id). Deleted reports are left out. ' +
      'No emails here — open a single report for them. A page past the end is an empty list.',
  })
  @ApiNotFoundResponse({
    type: V1ErrorResponseDto,
    description: ADMIN_NOT_FOUND_DESCRIPTION,
  })
  @ApiBadRequestResponse({
    type: ValidationErrorResponseDto,
    description:
      'Invalid query: `page` < 1 or `limit` outside 1..20. `errors[].path[0]` names the field.',
  })
  async getAdminUserReports(
    @Query() query: GetAdminUserReportsRequestDtoV1,
  ): Promise<AdminUserReportsResponseV1> {
    return await this.adminReportService.getAdminUserReports(query);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'Report id.' })
  @ApiOkResponse({
    type: GetAdminUserReportResponseDtoV1,
    description: 'The report, with the email of both users.',
  })
  @ApiNotFoundResponse({
    type: V1ErrorResponseDto,
    description: REPORT_NOT_FOUND_DESCRIPTION,
  })
  async getAdminUserReport(
    @Param('id') id: string,
  ): Promise<AdminUserReportResponseV1> {
    return await this.adminReportService.getAdminUserReport(id);
  }

  @Patch(':id/status')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'Report id.' })
  @ApiOkResponse({
    type: UpdateAdminUserReportStatusResponseDtoV1,
    description: 'The report after the update, in the same shape as `GET :id`.',
  })
  @ApiBadRequestResponse({
    type: ValidationErrorResponseDto,
    description:
      'Invalid body: `status` is missing or not one of `PENDING`, `REVIEWED`, `RESOLVED`.',
  })
  @ApiNotFoundResponse({
    type: V1ErrorResponseDto,
    description: REPORT_NOT_FOUND_DESCRIPTION,
  })
  async updateAdminUserReportStatus(
    @Param('id') id: string,
    @Body() dto: UpdateUserReportStatusRequestDtoV1,
  ): Promise<AdminUserReportResponseV1> {
    return await this.adminReportService.updateAdminUserReportStatus(id, dto);
  }
}
