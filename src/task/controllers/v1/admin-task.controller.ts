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
  ApiConflictResponse,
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
import { UpdateAdminTaskStatusRequestDtoV1 } from 'src/task/dtos/requests/v1/update-admin-task-status-request.dto';
import {
  AdminTasksResponseDtoV1,
  DeleteAdminTaskResponseDtoV1,
  GetAdminTaskResponseDtoV1,
  UpdateAdminTaskStatusResponseDtoV1,
} from 'src/task/dtos/responses/v1/admin-task-response.dto';
import {
  AdminTaskDeletedResponseV1,
  AdminTaskResponseV1,
  AdminTasksResponseV1,
} from 'src/task/interfaces/task';
import { AdminTaskServiceV1 } from 'src/task/services/v1/admin-task.service';

const ADMIN_NOT_FOUND_DESCRIPTION =
  'The `accessToken` is valid but its user no longer exists or was deleted ' +
  '(code `USER_NOT_FOUND`, "User not found").';
const TASK_NOT_FOUND_DESCRIPTION =
  'No task with this id, or it was deleted (code `TASK_NOT_FOUND`, "Task not found"); ' +
  'or the admin behind the `accessToken` no longer exists (code `USER_NOT_FOUND`).';

@AuthV1()
@UseGuards(SiteModeratorV1Guard)
@ApiExtraModels(
  V1ErrorResponseDto,
  V1SuspendedResponseDto,
  ValidationErrorResponseDto,
)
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
@Controller({ path: 'admin/tasks', version: '1' })
export class AdminTaskControllerV1 {
  constructor(private readonly adminTaskService: AdminTaskServiceV1) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: AdminTasksResponseDtoV1,
    description:
      'A page of tasks matching every given filter, newest first (ties by id); deleted tasks are left out. ' +
      '`pagination.total` counts the filtered tasks. A page past the end is an empty list.',
  })
  @ApiBadRequestResponse({
    type: ValidationErrorResponseDto,
    description:
      'Invalid query: unknown category / status, a blank or longer than 100 characters search, ' +
      'page < 1, limit outside 1..20. `errors[].path[0]` names the field.',
  })
  @ApiNotFoundResponse({
    type: V1ErrorResponseDto,
    description: ADMIN_NOT_FOUND_DESCRIPTION,
  })
  async getAdminTasks(
    @Query() query: GetAdminTasksRequestDtoV1,
  ): Promise<AdminTasksResponseV1> {
    return await this.adminTaskService.getAdminTasks(query);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'Task id.' })
  @ApiOkResponse({
    type: GetAdminTaskResponseDtoV1,
    description: 'The task with its location, organizer and donation goal.',
  })
  @ApiNotFoundResponse({
    type: V1ErrorResponseDto,
    description: TASK_NOT_FOUND_DESCRIPTION,
  })
  async getAdminTask(@Param('id') id: string): Promise<AdminTaskResponseV1> {
    return await this.adminTaskService.getAdminTask(id);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'Task id.' })
  @ApiOkResponse({
    type: UpdateAdminTaskStatusResponseDtoV1,
    description: 'The task after the update, in the same shape as `GET :id`.',
  })
  @ApiBadRequestResponse({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(ValidationErrorResponseDto) },
        { $ref: getSchemaPath(V1ErrorResponseDto) },
      ],
    },
    description:
      'Invalid body: `status` missing or not `confirmed` / `rejected`, `description` not a string or ' +
      'longer than 500 characters or with HTML tags (validation shape); or `rejected` with a missing / blank `description` ' +
      '(code `TASK_REJECTION_REASON_REQUIRED`, checked after the task is found).',
  })
  @ApiNotFoundResponse({
    type: V1ErrorResponseDto,
    description: TASK_NOT_FOUND_DESCRIPTION,
  })
  @ApiConflictResponse({
    type: V1ErrorResponseDto,
    description:
      'The task is `IN_PROGRESS`, `COMPLETED` or `CLOSED` and can no longer be moderated ' +
      '(code `TASK_STATUS_NOT_MODERATABLE`). Only `PENDING`, `CREATED` and `REJECTED` tasks can be.',
  })
  async updateAdminTaskStatus(
    @Param('id') id: string,
    @Body() body: UpdateAdminTaskStatusRequestDtoV1,
  ): Promise<AdminTaskResponseV1> {
    return await this.adminTaskService.updateAdminTaskStatus(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'Task id.' })
  @ApiOkResponse({
    type: DeleteAdminTaskResponseDtoV1,
    description:
      'The task is soft-deleted: it disappears from every task list and read, v1 and v2.',
  })
  @ApiNotFoundResponse({
    type: V1ErrorResponseDto,
    description: TASK_NOT_FOUND_DESCRIPTION,
  })
  async deleteAdminTask(
    @Param('id') id: string,
  ): Promise<AdminTaskDeletedResponseV1> {
    return await this.adminTaskService.deleteAdminTask(id);
  }
}
