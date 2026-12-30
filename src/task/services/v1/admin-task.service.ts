import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  EntityType,
  MembershipStatus,
  NotificationType,
  Prisma,
  TaskStatus,
} from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { ErrorCode, SuccessCode } from '@shared/constants/api-codes';
import { V1ApiException } from '@shared/exceptions/v1-api.exception';
import {
  ADMIN_TASK_LIMITS_V1,
  ADMIN_TASK_MODERATABLE_STATUSES_V1,
  ADMIN_TASK_ORGANIZATION_RECIPIENT_ROLES_V1,
  ADMIN_TASK_MODERATION_TARGET_STATUSES_V1,
  AdminTaskDeletedResponseV1,
  AdminTaskModerationHostRowV1,
  AdminTaskModerationNotificationDataV1,
  AdminTaskResponseV1,
  AdminTaskRowV1,
  AdminTasksParamsV1,
  AdminTasksResponseV1,
  UpdateAdminTaskStatusDataV1,
} from 'src/task/interfaces/task';
import { NOTIFICATION_CONTENT_LIMITS } from 'src/notification/interfaces/notification';
import { NotificationServiceV2 } from 'src/notification/services/v2/notification.service';
import { AdminTaskMapperV1 } from 'src/task/mappers/v1/admin-task.mapper';
import { AdminUserServiceV1 } from 'src/user/services/v1/admin-user.service';

// NOTE: not in legacy; added for the admin panel with the `admin/users` pagination shape and the v1 envelope.
@Injectable()
export class AdminTaskServiceV1 {
  private readonly logger = new Logger(AdminTaskServiceV1.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly adminTaskMapper: AdminTaskMapperV1,
    private readonly notificationService: NotificationServiceV2,
    private readonly adminUserService: AdminUserServiceV1,
  ) {}

  async getAdminTasks(
    params: AdminTasksParamsV1,
  ): Promise<AdminTasksResponseV1> {
    return await this.findAdminTasksPage(params);
  }

  // NOTE: every task the user takes part in: hosted by them personally or joined. Tasks hosted by an organization
  // the user belongs to are the organization's, not the user's.
  async getAdminTasksByUserId(
    userId: string,
    params: AdminTasksParamsV1,
  ): Promise<AdminTasksResponseV1> {
    await this.adminUserService.assertAdminUserExists(userId);

    return await this.findAdminTasksPage(params, {
      OR: [
        { host: { userId } },
        { participants: { some: { userId, deletedAt: null } } },
      ],
    });
  }

  private async findAdminTasksPage(
    params: AdminTasksParamsV1,
    userFilter?: Prisma.TaskWhereInput,
  ): Promise<AdminTasksResponseV1> {
    const {
      search,
      category,
      status,
      page = 1,
      limit = ADMIN_TASK_LIMITS_V1.PAGE_SIZE_DEFAULT,
    } = params;
    const where: Prisma.TaskWhereInput = {
      deletedAt: null,
      status,
      categories: category ? { has: category } : undefined,
      // NOTE: under AND, because the search already takes the top-level OR.
      AND: userFilter,
      OR: this.buildAdminTaskSearchFilter(search),
    };

    const [total, tasks] = await this.prisma.$transaction([
      this.prisma.task.count({ where }),
      this.prisma.task.findMany({
        where,
        orderBy: [
          { createdAt: Prisma.SortOrder.desc },
          { id: Prisma.SortOrder.asc },
        ],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          title: true,
          imageUrl: true,
          status: true,
          categories: true,
          taskLocation: {
            select: {
              name: true,
              location: {
                select: { country: true, region: true, city: true },
              },
            },
          },
          host: {
            select: {
              type: true,
              user: {
                select: {
                  id: true,
                  name: true,
                  userProfile: { select: { avatar: true } },
                },
              },
              organization: {
                select: { id: true, name: true, avatarUrl: true },
              },
            },
          },
        },
      }),
    ]);

    return this.adminTaskMapper.toAdminTasksResponse(tasks, total, page, limit);
  }

  async getAdminTask(id: string): Promise<AdminTaskResponseV1> {
    const task = await this.findAdminTaskRow(id);

    if (!task) {
      throw this.taskNotFoundException();
    }

    return this.adminTaskMapper.toAdminTaskResponse(
      task,
      SuccessCode.TASK_RETRIEVED,
    );
  }

  async updateAdminTaskStatus(
    id: string,
    data: UpdateAdminTaskStatusDataV1,
  ): Promise<AdminTaskResponseV1> {
    const { status, description } = data;
    const task = await this.prisma.task.findFirst({
      where: { id, deletedAt: null },
      select: {
        title: true,
        status: true,
        rejectionReason: true,
        host: {
          select: {
            user: { select: { id: true, deletedAt: true } },
            organization: {
              select: {
                members: {
                  where: {
                    role: { in: ADMIN_TASK_ORGANIZATION_RECIPIENT_ROLES_V1 },
                    status: MembershipStatus.ACTIVE,
                    deletedAt: null,
                    user: { deletedAt: null },
                  },
                  select: { userId: true },
                },
              },
            },
          },
        },
      },
    });

    if (!task) {
      throw this.taskNotFoundException();
    }

    if (!ADMIN_TASK_MODERATABLE_STATUSES_V1.includes(task.status)) {
      throw new V1ApiException(
        HttpStatus.CONFLICT,
        `Task in status ${task.status} cannot be moderated`,
        ErrorCode.TASK_STATUS_NOT_MODERATABLE,
      );
    }

    const nextStatus = ADMIN_TASK_MODERATION_TARGET_STATUSES_V1[status];
    const isRejected = nextStatus === TaskStatus.REJECTED;
    const trimmedDescription = description?.trim() || null;

    if (isRejected && trimmedDescription === null) {
      throw new V1ApiException(
        HttpStatus.BAD_REQUEST,
        'Description is required when rejecting a task',
        ErrorCode.TASK_REJECTION_REASON_REQUIRED,
      );
    }

    // NOTE: a confirmed task drops any earlier rejection reason; the description is kept only for REJECTED.
    const rejectionReason = isRejected ? trimmedDescription : null;

    try {
      await this.prisma.task.update({
        where: { id, deletedAt: null },
        data: { status: nextStatus, rejectionReason },
        select: { id: true },
      });
    } catch (error) {
      throw this.mapTaskWriteError(error);
    }

    // NOTE: a repeated identical decision (confirm a CREATED task, reject again with the same reason) is not news.
    if (
      task.status !== nextStatus ||
      task.rejectionReason !== rejectionReason
    ) {
      await this.notifyAdminTaskOrganizers({
        taskId: id,
        taskTitle: task.title,
        status: nextStatus,
        rejectionReason,
        recipientIds: this.getAdminTaskOrganizerIds(task.host),
      });
    }

    const updatedTask = await this.findAdminTaskRow(id);

    if (!updatedTask) {
      throw this.taskNotFoundException();
    }

    return this.adminTaskMapper.toAdminTaskResponse(
      updatedTask,
      SuccessCode.TASK_STATUS_UPDATED,
    );
  }

  // NOTE: soft delete like v2 — every task read filters `deletedAt: null`, so the task disappears everywhere.
  async deleteAdminTask(id: string): Promise<AdminTaskDeletedResponseV1> {
    try {
      await this.prisma.task.update({
        where: { id, deletedAt: null },
        data: { deletedAt: new Date() },
        select: { id: true },
      });
    } catch (error) {
      throw this.mapTaskWriteError(error);
    }

    return this.adminTaskMapper.toAdminTaskDeletedResponse(id);
  }

  // NOTE: a user-hosted task notifies its user, an organization-hosted one every active ADMIN / MODERATOR of it
  // (the people who may edit the task, see OrganizationAccessService.isOrganizationManager).
  private getAdminTaskOrganizerIds(
    host: AdminTaskModerationHostRowV1,
  ): string[] {
    const { user, organization } = host;

    if (organization) {
      return organization.members.map((member) => member.userId);
    }

    if (user && user.deletedAt === null) {
      return [user.id];
    }

    return [];
  }

  // NOTE: best effort — the decision is already saved, so a failed notification is logged, never answered as 500.
  private async notifyAdminTaskOrganizers(
    data: AdminTaskModerationNotificationDataV1,
  ): Promise<void> {
    const { taskId, taskTitle, status, rejectionReason, recipientIds } = data;
    const isRejected = status === TaskStatus.REJECTED;
    const results = await Promise.allSettled(
      recipientIds.map((userId) =>
        this.notificationService.createNotification({
          userId,
          type: isRejected
            ? NotificationType.TASK_REJECTED
            : NotificationType.TASK_VALIDATED,
          relatedId: taskId,
          entityType: EntityType.TASK,
          params: { taskTitle: this.toNotificationTaskTitle(taskTitle) },
          metadata: isRejected ? { rejectionReason } : undefined,
        }),
      ),
    );

    for (const result of results) {
      if (result.status === 'rejected') {
        this.logger.error(
          `Failed to notify an organizer of task ${taskId} about ${status}`,
          result.reason instanceof Error ? result.reason.stack : undefined,
        );
      }
    }
  }

  // NOTE: v1 create puts no limit on the title, the notification param does; a longer title is cut with an ellipsis
  // instead of losing the notification.
  private toNotificationTaskTitle(taskTitle: string): string {
    const maxLength = NOTIFICATION_CONTENT_LIMITS.PARAM_VALUE_MAX_LENGTH;

    if (taskTitle.length <= maxLength) {
      return taskTitle;
    }

    return `${taskTitle.slice(0, maxLength - 1)}…`;
  }

  // NOTE: Prisma does not escape LIKE wildcards in `contains`, so `%`, `_` and `\` are escaped here
  // or `%` would match every task.
  private buildAdminTaskSearchFilter(
    search?: string,
  ): Prisma.TaskWhereInput[] | undefined {
    if (!search) {
      return undefined;
    }

    const searchFilter: Prisma.StringFilter = {
      contains: search.replace(/[\\%_]/g, '\\$&'),
      mode: Prisma.QueryMode.insensitive,
    };

    return [
      { title: searchFilter },
      { taskLocation: { name: searchFilter } },
      { taskLocation: { location: { city: searchFilter } } },
      { taskLocation: { location: { region: searchFilter } } },
      { taskLocation: { location: { country: searchFilter } } },
      { host: { user: { name: searchFilter } } },
      { host: { organization: { name: searchFilter } } },
    ];
  }

  private async findAdminTaskRow(id: string): Promise<AdminTaskRowV1 | null> {
    return await this.prisma.task.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        title: true,
        description: true,
        imageUrl: true,
        status: true,
        rejectionReason: true,
        categories: true,
        startDate: true,
        endDate: true,
        amount: true,
        currentAmount: true,
        currency: true,
        requirements: true,
        createdAt: true,
        taskLocation: {
          select: {
            name: true,
            latitude: true,
            longitude: true,
            location: { select: { country: true, region: true, city: true } },
          },
        },
        host: {
          select: {
            type: true,
            user: {
              select: {
                id: true,
                name: true,
                userProfile: { select: { avatar: true } },
              },
            },
            organization: {
              select: { id: true, name: true, avatarUrl: true },
            },
          },
        },
      },
    });
  }

  // NOTE: P2025 — the task was deleted (or never existed) between the check and the write.
  private mapTaskWriteError(error: unknown): unknown {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      return this.taskNotFoundException();
    }

    return error;
  }

  private taskNotFoundException(): V1ApiException {
    return new V1ApiException(
      HttpStatus.NOT_FOUND,
      'Task not found',
      ErrorCode.TASK_NOT_FOUND,
    );
  }
}
