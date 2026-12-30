import { Injectable, Logger } from '@nestjs/common';
import {
  EntityType,
  MembershipStatus,
  NotificationType,
  TaskStatus,
} from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import {
  CreateNotificationV2,
  NOTIFICATION_CONTENT_LIMITS,
} from 'src/notification/interfaces/notification';
import { NotificationServiceV2 } from 'src/notification/services/v2/notification.service';
import {
  TASK_ORGANIZER_ROLES,
  TASK_STATUS_NOTIFICATION_TYPES,
  TaskOrganizersHostRow,
  TaskOrganizersNotificationData,
  TaskStatusNotificationData,
} from 'src/task/interfaces/task';

// NOTE: best effort — the status is already saved, so a failed notification is logged, never answered as 500.
@Injectable()
export class TaskNotificationService {
  private readonly logger = new Logger(TaskNotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationServiceV2,
  ) {}

  // NOTE: the rejection reason goes to the organizers only; participants just learn about the new status.
  async notifyTaskStatusChanged(
    data: TaskStatusNotificationData,
  ): Promise<void> {
    const { taskId, taskTitle, status, rejectionReason, participantIds } = data;
    const type = TASK_STATUS_NOTIFICATION_TYPES[status];

    if (type === undefined) {
      return;
    }

    let recipientIds = participantIds;

    if (status === TaskStatus.REJECTED) {
      const organizerIds = await this.findTaskOrganizerIds(taskId);

      await this.notifyTaskOrganizers({
        taskId,
        taskTitle,
        status,
        rejectionReason,
        recipientIds: organizerIds,
      });

      recipientIds = participantIds.filter((id) => !organizerIds.includes(id));
    }

    await this.createTaskNotifications(taskId, recipientIds, {
      type,
      params: { taskTitle: this.toNotificationTaskTitle(taskTitle) },
    });
  }

  async notifyTaskOrganizers(
    data: TaskOrganizersNotificationData,
  ): Promise<void> {
    const { taskId, taskTitle, status, rejectionReason, recipientIds } = data;
    const isRejected = status === TaskStatus.REJECTED;

    await this.createTaskNotifications(taskId, recipientIds, {
      type: isRejected
        ? NotificationType.TASK_REJECTED
        : NotificationType.TASK_VALIDATED,
      params: { taskTitle: this.toNotificationTaskTitle(taskTitle) },
      metadata: isRejected ? { rejectionReason } : undefined,
    });
  }

  // NOTE: a user-hosted task notifies its user, an organization-hosted one every active ADMIN / MODERATOR of it
  // (the people who may edit the task, see OrganizationAccessService.isOrganizationManager).
  getTaskOrganizerIds(host: TaskOrganizersHostRow): string[] {
    const { user, organization } = host;

    if (organization) {
      return organization.members.map((member) => member.userId);
    }

    if (user && user.deletedAt === null) {
      return [user.id];
    }

    return [];
  }

  private async findTaskOrganizerIds(taskId: string): Promise<string[]> {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      select: {
        host: {
          select: {
            user: { select: { id: true, deletedAt: true } },
            organization: {
              select: {
                members: {
                  where: {
                    role: { in: TASK_ORGANIZER_ROLES },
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
      return [];
    }

    return this.getTaskOrganizerIds(task.host);
  }

  private async createTaskNotifications(
    taskId: string,
    recipientIds: string[],
    content: Pick<CreateNotificationV2, 'type' | 'params' | 'metadata'>,
  ): Promise<void> {
    const results = await Promise.allSettled(
      recipientIds.map((userId) =>
        this.notificationService.createNotification({
          userId,
          relatedId: taskId,
          entityType: EntityType.TASK,
          ...content,
        }),
      ),
    );

    for (const result of results) {
      if (result.status === 'rejected') {
        this.logger.error(
          `Failed to send ${content.type} notification for task ${taskId}`,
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
}
