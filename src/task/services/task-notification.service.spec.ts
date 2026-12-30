import { Logger } from '@nestjs/common';
import { EntityType, NotificationType, TaskStatus } from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { createNotificationSchemaV2 } from 'src/notification/dtos/generic/v2/create-notification.dto';
import { NotificationServiceV2 } from 'src/notification/services/v2/notification.service';
import {
  TASK_REJECTION_REASON_MAX_LENGTH,
  TaskStatusNotificationData,
} from 'src/task/interfaces/task';
import { TaskNotificationService } from 'src/task/services/task-notification.service';

// NOTE: `jose` is ESM-only and Jest does not transform it.
jest.mock('@shared/services/tokens.service', () => ({
  TokensService: class TokensService {},
}));

describe('TaskNotificationService', () => {
  const organizerId = '6214bc53-5a33-46f4-a66a-821202085a67';
  const participantId = '7214bc53-5a33-46f4-a66a-821202085a68';
  const taskId = '8214bc53-5a33-46f4-a66a-821202085a69';
  const prisma = { task: { findUnique: jest.fn() } };
  const notificationService = { createNotification: jest.fn() };
  const service = new TaskNotificationService(
    prisma as unknown as PrismaService,
    notificationService as unknown as NotificationServiceV2,
  );
  const rejected: TaskStatusNotificationData = {
    taskId,
    taskTitle: 'Clean park',
    status: TaskStatus.REJECTED,
    rejectionReason: 'Spam',
    participantIds: [organizerId, participantId],
  };
  const sent = (): unknown[] =>
    notificationService.createNotification.mock.calls.map(
      ([notification]: unknown[]) => notification,
    );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.task.findUnique.mockResolvedValue({
      host: { user: { id: organizerId, deletedAt: null }, organization: null },
    });
  });

  it('should send the reason to the organizer once and leave it out for participants', async () => {
    await service.notifyTaskStatusChanged(rejected);

    const common = {
      type: NotificationType.TASK_REJECTED,
      relatedId: taskId,
      entityType: EntityType.TASK,
      params: { taskTitle: 'Clean park' },
    };

    expect(sent()).toEqual([
      {
        ...common,
        userId: organizerId,
        metadata: { rejectionReason: 'Spam' },
      },
      { ...common, userId: participantId },
    ]);
  });

  it('should send the reason to every manager of the hosting organization', async () => {
    prisma.task.findUnique.mockResolvedValue({
      host: {
        user: null,
        organization: { members: [{ userId: 'm1' }, { userId: 'm2' }] },
      },
    });

    await service.notifyTaskStatusChanged({ ...rejected, participantIds: [] });

    expect(sent()).toEqual([
      expect.objectContaining({ userId: 'm1' }),
      expect.objectContaining({ userId: 'm2' }),
    ]);
  });

  it('should not look for organizers for any other status', async () => {
    await service.notifyTaskStatusChanged({
      ...rejected,
      status: TaskStatus.COMPLETED,
      rejectionReason: null,
    });

    expect(prisma.task.findUnique).not.toHaveBeenCalled();
    expect(sent()).toHaveLength(2);
  });

  it('should send nothing for a status without a notification type', async () => {
    await service.notifyTaskStatusChanged({
      ...rejected,
      status: TaskStatus.IN_PROGRESS,
    });

    expect(sent()).toEqual([]);
  });

  it('should stay within the notification limits with the longest reason and a long title', async () => {
    await service.notifyTaskStatusChanged({
      ...rejected,
      taskTitle: 't'.repeat(300),
      rejectionReason: 'a'.repeat(TASK_REJECTION_REASON_MAX_LENGTH),
    });

    expect(sent()).toHaveLength(2);

    for (const notification of sent()) {
      expect(createNotificationSchemaV2.safeParse(notification).success).toBe(
        true,
      );
    }
  });

  it('should log a failed notification and still send the others', async () => {
    const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    notificationService.createNotification.mockRejectedValueOnce(
      new Error('db down'),
    );

    await expect(
      service.notifyTaskStatusChanged(rejected),
    ).resolves.toBeUndefined();
    expect(sent()).toHaveLength(2);
    expect(logError).toHaveBeenCalledTimes(1);
  });
});
