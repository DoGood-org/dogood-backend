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
import { GetAdminTasksRequestDtoV1 } from 'src/task/dtos/requests/v1/get-admin-tasks-request.dto';
import { AdminTasksResponseDtoV1 } from 'src/task/dtos/responses/v1/admin-task-response.dto';
import { AdminTasksResponseV1 } from 'src/task/interfaces/task';
import { AdminTaskServiceV1 } from 'src/task/services/v1/admin-task.service';

@AuthV1()
@UseGuards(SiteModeratorV1Guard)
@ApiExtraModels(V1ErrorResponseDto, V1SuspendedResponseDto)
@Controller({ path: 'admin/users/:id/tasks', version: '1' })
export class AdminUserTasksControllerV1 {
  constructor(private readonly adminTaskService: AdminTaskServiceV1) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'User id.' })
  @ApiOkResponse({
    type: AdminTasksResponseDtoV1,
    description:
      'A page of the tasks the user hosts or has joined, same filters and shape as `GET /admin/tasks`. ' +
      'Newest first (ties by id); deleted tasks are left out. A page past the end is an empty list.',
  })
  @ApiBadRequestResponse({
    type: ValidationErrorResponseDto,
    description:
      'Invalid query, same rules as `GET /admin/tasks`. `errors[].path[0]` names the field.',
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
  async getAdminTasksByUserId(
    @Param('id') id: string,
    @Query() query: GetAdminTasksRequestDtoV1,
  ): Promise<AdminTasksResponseV1> {
    return await this.adminTaskService.getAdminTasksByUserId(id, query);
  }
}
