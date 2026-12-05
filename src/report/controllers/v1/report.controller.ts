import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { AuthV1 } from '@shared/decorators/auth-v1.decorator';
import { User } from '@shared/decorators/user.decorator';
import {
  ValidationErrorResponseDto,
  V1ErrorResponseDto,
  V1SuspendedResponseDto,
} from '@shared/swagger/error-response.dto';
import { CreateUserReportRequestDtoV1 } from 'src/report/dtos/requests/v1/create-user-report-request.dto';
import { UserReportResponseDtoV1 } from 'src/report/dtos/responses/v1/user-report-response.dto';
import { UserReportResponseV1 } from 'src/report/interfaces/report';
import { ReportServiceV1 } from 'src/report/services/v1/report.service';

@AuthV1()
@ApiExtraModels(
  ValidationErrorResponseDto,
  V1ErrorResponseDto,
  V1SuspendedResponseDto,
)
@Controller({ path: 'reports', version: '1' })
export class ReportControllerV1 {
  constructor(private readonly reportService: ReportServiceV1) {}

  @Post('users')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({
    type: UserReportResponseDtoV1,
    description:
      'The stored report. The author is always the logged-in user and a new report is always `PENDING`; ' +
      'any `authorUserId`, `status` or `id` in the body is ignored.',
  })
  @ApiBadRequestResponse({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(ValidationErrorResponseDto) },
        { $ref: getSchemaPath(V1ErrorResponseDto) },
      ],
    },
    description:
      'Invalid body: `targetUserId` is not a UUID or `reason` is not a `UserReportReason` ' +
      '(plain Nest validation shape); or the user reports themselves ' +
      '(code `USER_REPORT_SELF_FORBIDDEN`, "You cannot report yourself"); or the target is banned ' +
      'and the ban is still in force (code `USER_REPORT_TARGET_BANNED`, ' +
      '"This user is banned and cannot be reported").',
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
      'The author has not verified their email (`AUTH_EMAIL_NOT_VERIFIED`) or is banned ' +
      '(`USER_WAS_BANNED` with `bannedUser`; the auth cookies are cleared).',
  })
  @ApiNotFoundResponse({
    type: V1ErrorResponseDto,
    description:
      'The author behind the `accessToken` or the target user does not exist or was deleted ' +
      '(code `USER_NOT_FOUND`, "User not found").',
  })
  async createUserReport(
    @User('id') authorUserId: string,
    @Body() dto: CreateUserReportRequestDtoV1,
  ): Promise<UserReportResponseV1> {
    return await this.reportService.createUserReport(authorUserId, dto);
  }
}
