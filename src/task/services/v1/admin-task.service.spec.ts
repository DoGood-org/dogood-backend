import { HttpStatus, Logger } from '@nestjs/common';
import {
  CategoryType,
  EntityType,
  HostType,
  MembershipStatus,
  NotificationType,
  OrganizationRole,
  Prisma,
  TaskStatus,
} from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { ErrorCode, SuccessCode } from '@shared/constants/api-codes';
import { V1ApiException } from '@shared/exceptions/v1-api.exception';
import {
  AdminTaskModerationStatusV1,
  AdminTaskRowV1,
} from 'src/task/interfaces/task';
import { NotificationServiceV2 } from 'src/notification/services/v2/notification.service';
import { AdminTaskMapperV1 } from 'src/task/mappers/v1/admin-task.mapper';
import { TaskNotificationService } from 'src/task/services/task-notification.service';
import { AdminTaskServiceV1 } from 'src/task/services/v1/admin-task.service';
import { AdminUserServiceV1 } from 'src/user/services/v1/admin-user.service';

// NOTE: NotificationServiceV2 reaches TokensService through the realtime gateway; `jose` is ESM only and Jest
// does not transform it, and the service is mocked anyway.
jest.mock('@shared/services/tokens.service', () => ({
  TokensService: class {},
}));

describe('AdminTaskServiceV1', () => {
  const prisma = {
    $transaction: jest.fn(),
    task: {
      count: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };
  const notificationService = { createNotification: jest.fn() };
  const adminUserService = { assertAdminUserExists: jest.fn() };
  const service = new AdminTaskServiceV1(
    prisma as unknown as PrismaService,
    new AdminTaskMapperV1(),
    new TaskNotificationService(
      prisma as unknown as PrismaService,
      notificationService as unknown as NotificationServiceV2,
    ),
    adminUserService as unknown as AdminUserServiceV1,
  );

  const taskRow: AdminTaskRowV1 = {
    id: 'task-id',
    title: 'Clean the park',
    description: 'Bring gloves',
    imageUrl: 'https://cdn.test/park.png',
    status: TaskStatus.PENDING,
    rejectionReason: null,
    categories: [CategoryType.NATURE],
    startDate: new Date('2026-12-20T09:00:00Z'),
    endDate: new Date('2026-12-20T13:30:00Z'),
    amount: 1000,
    currentAmount: 250,
    currency: 'UAH',
    requirements: 'Gloves',
    createdAt: new Date('2026-12-01T10:00:00Z'),
    taskLocation: {
      name: 'Central park',
      latitude: 50.45,
      longitude: 30.52,
      location: { country: 'Ukraine', region: 'Kyiv', city: 'Kyiv' },
    },
    host: {
      type: HostType.USER,
      user: { id: 'user-id', name: 'Ann', userProfile: { avatar: null } },
      organization: null,
    },
  };

  const prismaError = (code: string): Prisma.PrismaClientKnownRequestError =>
    new Prisma.PrismaClientKnownRequestError(code, {
      code,
      clientVersion: 'test',
    });

  const catchV1Exception = async (
    promise: Promise<unknown>,
  ): Promise<V1ApiException> => {
    const error: unknown = await promise.catch((e: unknown) => e);

    expect(error).toBeInstanceOf(V1ApiException);

    return error as V1ApiException;
  };

  const expectTaskNotFound = async (
    promise: Promise<unknown>,
  ): Promise<void> => {
    const error = await catchV1Exception(promise);

    expect(error.getStatus()).toBe(HttpStatus.NOT_FOUND);
    expect(error.getResponse()).toMatchObject({
      status: 'error',
      statusCode: HttpStatus.NOT_FOUND,
      code: ErrorCode.TASK_NOT_FOUND,
      message: 'Task not found',
    });
  };

  const givenTaskPage = (rows: unknown[], total: number): void => {
    prisma.task.count.mockReturnValue('count-query');
    prisma.task.findMany.mockReturnValue('list-query');
    prisma.$transaction.mockResolvedValue([total, rows]);
  };

  const lastListQuery = (): {
    where: Prisma.TaskWhereInput;
    skip: number;
    take: number;
    orderBy: unknown;
  } => {
    const [[query]] = prisma.task.findMany.mock.calls as [
      [
        {
          where: Prisma.TaskWhereInput;
          skip: number;
          take: number;
          orderBy: unknown;
        },
      ],
    ];

    return query;
  };

  const lastUpdate = (): { where: unknown; data: unknown } => {
    const [[query]] = prisma.task.update.mock.calls as [
      [{ where: unknown; data: unknown }],
    ];

    return query;
  };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  describe('getAdminTasksByUserId', () => {
    const userFilter = {
      OR: [
        { host: { userId: 'user-id' } },
        { participants: { some: { userId: 'user-id', deletedAt: null } } },
      ],
    };

    it('should list and count the live tasks the user hosts or has joined', async () => {
      givenTaskPage([taskRow], 1);

      const result = await service.getAdminTasksByUserId('user-id', {});
      const [[countQuery]] = prisma.task.count.mock.calls as [
        [{ where: unknown }],
      ];

      expect(adminUserService.assertAdminUserExists).toHaveBeenCalledWith(
        'user-id',
      );
      expect(lastListQuery().where).toEqual({
        deletedAt: null,
        AND: userFilter,
      });
      expect(countQuery.where).toEqual(lastListQuery().where);
      expect(result.data.tasks.map(({ id }) => id)).toEqual(['task-id']);
      expect(result.pagination.total).toBe(1);
    });

    it('should keep the user filter next to the search and the other filters', async () => {
      givenTaskPage([], 0);

      await service.getAdminTasksByUserId('user-id', {
        search: 'park',
        status: TaskStatus.PENDING,
        page: 2,
        limit: 5,
      });

      expect(lastListQuery()).toMatchObject({ skip: 5, take: 5 });
      expect(lastListQuery().where).toMatchObject({
        status: TaskStatus.PENDING,
        AND: userFilter,
      });
      expect(lastListQuery().where.OR).toHaveLength(7);
    });

    it('should read nothing and pass the 404 on for a missing or deleted user', async () => {
      const failure = new Error('user not found');
      adminUserService.assertAdminUserExists.mockRejectedValue(failure);

      await expect(service.getAdminTasksByUserId('user-id', {})).rejects.toBe(
        failure,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('getAdminTasks', () => {
    it('should list only live tasks, newest first with a unique tiebreaker', async () => {
      givenTaskPage([], 0);

      await service.getAdminTasks({});

      expect(lastListQuery().where).toEqual({ deletedAt: null });
      expect(lastListQuery().orderBy).toEqual([
        { createdAt: Prisma.SortOrder.desc },
        { id: Prisma.SortOrder.asc },
      ]);
    });

    it('should count with the very same filter it lists with, in one transaction', async () => {
      givenTaskPage([], 0);

      await service.getAdminTasks({
        search: 'park',
        category: CategoryType.ANIMAL,
        status: TaskStatus.REJECTED,
      });

      const [[countQuery]] = prisma.task.count.mock.calls as [
        [{ where: unknown }],
      ];

      expect(countQuery.where).toEqual(lastListQuery().where);
      expect(prisma.$transaction).toHaveBeenCalledWith([
        'count-query',
        'list-query',
      ]);
    });

    it('should filter by status exactly and by a category the task has', async () => {
      givenTaskPage([], 0);

      await service.getAdminTasks({
        category: CategoryType.FOOD,
        status: TaskStatus.PENDING,
      });

      expect(lastListQuery().where).toMatchObject({
        status: TaskStatus.PENDING,
        categories: { has: CategoryType.FOOD },
      });
    });

    it('should search the title, every part of the location and both kinds of organizer', async () => {
      givenTaskPage([], 0);

      await service.getAdminTasks({ search: 'kyiv' });

      const filter = {
        contains: 'kyiv',
        mode: Prisma.QueryMode.insensitive,
      };

      expect(lastListQuery().where.OR).toEqual([
        { title: filter },
        { taskLocation: { name: filter } },
        { taskLocation: { location: { city: filter } } },
        { taskLocation: { location: { region: filter } } },
        { taskLocation: { location: { country: filter } } },
        { host: { user: { name: filter } } },
        { host: { organization: { name: filter } } },
      ]);
    });

    it.each([
      ['%', '\\%'],
      ['50_off', '50\\_off'],
      ['back\\slash', 'back\\\\slash'],
    ])(
      'should match %j literally instead of as a LIKE wildcard',
      async (search, escaped) => {
        givenTaskPage([], 0);

        await service.getAdminTasks({ search });

        expect(lastListQuery().where.OR).toContainEqual({
          title: { contains: escaped, mode: Prisma.QueryMode.insensitive },
        });
      },
    );

    it.each([
      ['defaults to the first page of 20', {}, 0, 20],
      ['page 3 of 5', { page: 3, limit: 5 }, 10, 5],
      ['the default limit on page 2', { page: 2 }, 20, 20],
    ])(
      'should skip and take the right rows: %s',
      async (_label, params, skip, take) => {
        givenTaskPage([], 0);

        await service.getAdminTasks(params);

        expect(lastListQuery()).toMatchObject({ skip, take });
      },
    );

    it('should answer the list items and the pagination', async () => {
      givenTaskPage([taskRow], 41);

      const result = await service.getAdminTasks({ page: 2, limit: 20 });

      expect(result.code).toBe(SuccessCode.TASKS_RETRIEVED);
      expect(result.data.tasks).toEqual([
        {
          id: 'task-id',
          image: 'https://cdn.test/park.png',
          title: 'Clean the park',
          location: {
            name: 'Central park',
            country: 'Ukraine',
            region: 'Kyiv',
            city: 'Kyiv',
          },
          organizedBy: {
            type: HostType.USER,
            id: 'user-id',
            name: 'Ann',
            avatar: null,
          },
          status: TaskStatus.PENDING,
          categories: [CategoryType.NATURE],
        },
      ]);
      expect(result.pagination).toEqual({
        total: 41,
        page: 2,
        limit: 20,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: true,
      });
    });

    it('should answer an empty page past the end without failing', async () => {
      givenTaskPage([], 3);

      const result = await service.getAdminTasks({ page: 5, limit: 20 });

      expect(result.data.tasks).toEqual([]);
      expect(result.pagination).toMatchObject({
        total: 3,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: true,
      });
    });
  });

  describe('getAdminTask', () => {
    it('should read only a live task', async () => {
      prisma.task.findFirst.mockResolvedValue(taskRow);

      await service.getAdminTask('task-id');

      expect(prisma.task.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'task-id', deletedAt: null } }),
      );
    });

    it('should answer the task details', async () => {
      prisma.task.findFirst.mockResolvedValue(taskRow);

      const result = await service.getAdminTask('task-id');

      expect(result).toEqual({
        status: 'success',
        code: SuccessCode.TASK_RETRIEVED,
        data: {
          id: 'task-id',
          image: 'https://cdn.test/park.png',
          title: 'Clean the park',
          description: 'Bring gloves',
          status: TaskStatus.PENDING,
          rejectionReason: null,
          categories: [CategoryType.NATURE],
          startDate: taskRow.startDate,
          endDate: taskRow.endDate,
          location: {
            name: 'Central park',
            country: 'Ukraine',
            region: 'Kyiv',
            city: 'Kyiv',
            latitude: 50.45,
            longitude: 30.52,
          },
          organizedBy: {
            type: HostType.USER,
            id: 'user-id',
            name: 'Ann',
            avatar: null,
          },
          donateGoal: {
            collected: 250,
            goal: 1000,
            remaining: 750,
            currency: 'UAH',
          },
          requirements: 'Gloves',
          createdAt: taskRow.createdAt,
        },
      });
    });

    it('should answer 404 TASK_NOT_FOUND for a missing or deleted task', async () => {
      prisma.task.findFirst.mockResolvedValue(null);

      await expectTaskNotFound(service.getAdminTask('missing-id'));
    });
  });

  describe('updateAdminTaskStatus', () => {
    const userHost = {
      user: { id: 'host-user-id', deletedAt: null },
      organization: null,
    };

    const givenModerationRow = (row: {
      status: TaskStatus;
      rejectionReason?: string | null;
      host?: unknown;
    }): void => {
      const { status, rejectionReason = null, host = userHost } = row;

      prisma.task.findFirst
        .mockResolvedValueOnce({
          title: 'Clean the park',
          status,
          rejectionReason,
          host,
        })
        .mockResolvedValueOnce({ ...taskRow, status });
      prisma.task.update.mockResolvedValue({ id: 'task-id' });
      notificationService.createNotification.mockResolvedValue({});
    };

    const givenTaskInStatus = (status: TaskStatus): void => {
      givenModerationRow({ status });
    };

    it('should confirm a pending task as CREATED and clear any rejection reason', async () => {
      givenTaskInStatus(TaskStatus.PENDING);

      await service.updateAdminTaskStatus('task-id', {
        status: AdminTaskModerationStatusV1.CONFIRMED,
      });

      expect(lastUpdate()).toEqual({
        where: { id: 'task-id', deletedAt: null },
        data: { status: TaskStatus.CREATED, rejectionReason: null },
        select: { id: true },
      });
    });

    it('should not keep a description sent with confirmed', async () => {
      givenTaskInStatus(TaskStatus.REJECTED);

      await service.updateAdminTaskStatus('task-id', {
        status: AdminTaskModerationStatusV1.CONFIRMED,
        description: 'Looks fine now',
      });

      expect(lastUpdate().data).toEqual({
        status: TaskStatus.CREATED,
        rejectionReason: null,
      });
    });

    it('should reject a task with the trimmed description as the reason', async () => {
      givenTaskInStatus(TaskStatus.PENDING);

      await service.updateAdminTaskStatus('task-id', {
        status: AdminTaskModerationStatusV1.REJECTED,
        description: '  Spam  ',
      });

      expect(lastUpdate().data).toEqual({
        status: TaskStatus.REJECTED,
        rejectionReason: 'Spam',
      });
    });

    it.each([
      ['missing', undefined],
      ['null', null],
      ['empty', ''],
      ['blank', '   \n\t'],
    ])(
      'should answer 400 TASK_REJECTION_REASON_REQUIRED for rejected with a %s description and write nothing',
      async (_label, description) => {
        givenTaskInStatus(TaskStatus.PENDING);

        const error = await catchV1Exception(
          service.updateAdminTaskStatus('task-id', {
            status: AdminTaskModerationStatusV1.REJECTED,
            description,
          }),
        );

        expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
        expect(error.getResponse()).toMatchObject({
          code: ErrorCode.TASK_REJECTION_REASON_REQUIRED,
        });
        expect(prisma.task.update).not.toHaveBeenCalled();
      },
    );

    it('should answer 404 before looking at the body', async () => {
      prisma.task.findFirst.mockResolvedValue(null);

      await expectTaskNotFound(
        service.updateAdminTaskStatus('missing-id', {
          status: AdminTaskModerationStatusV1.REJECTED,
        }),
      );
      expect(prisma.task.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'missing-id', deletedAt: null },
        }),
      );
      expect(prisma.task.update).not.toHaveBeenCalled();
    });

    it.each([TaskStatus.PENDING, TaskStatus.CREATED, TaskStatus.REJECTED])(
      'should let a %s task be moderated again',
      async (status) => {
        givenTaskInStatus(status);

        await expect(
          service.updateAdminTaskStatus('task-id', {
            status: AdminTaskModerationStatusV1.CONFIRMED,
          }),
        ).resolves.toMatchObject({ code: SuccessCode.TASK_STATUS_UPDATED });
      },
    );

    it.each([TaskStatus.IN_PROGRESS, TaskStatus.COMPLETED, TaskStatus.CLOSED])(
      'should answer 409 TASK_STATUS_NOT_MODERATABLE for a %s task and write nothing',
      async (status) => {
        givenTaskInStatus(status);

        const error = await catchV1Exception(
          service.updateAdminTaskStatus('task-id', {
            status: AdminTaskModerationStatusV1.CONFIRMED,
          }),
        );

        expect(error.getStatus()).toBe(HttpStatus.CONFLICT);
        expect(error.getResponse()).toMatchObject({
          code: ErrorCode.TASK_STATUS_NOT_MODERATABLE,
        });
        expect(prisma.task.update).not.toHaveBeenCalled();
      },
    );

    it('should answer the task as it is after the update', async () => {
      givenModerationRow({ status: TaskStatus.PENDING });
      prisma.task.findFirst.mockReset();
      prisma.task.findFirst
        .mockResolvedValueOnce({
          title: 'Clean the park',
          status: TaskStatus.PENDING,
          rejectionReason: null,
          host: userHost,
        })
        .mockResolvedValueOnce({
          ...taskRow,
          status: TaskStatus.REJECTED,
          rejectionReason: 'Spam',
        });

      const result = await service.updateAdminTaskStatus('task-id', {
        status: AdminTaskModerationStatusV1.REJECTED,
        description: 'Spam',
      });

      expect(result.code).toBe(SuccessCode.TASK_STATUS_UPDATED);
      expect(result.data).toMatchObject({
        id: 'task-id',
        status: TaskStatus.REJECTED,
        rejectionReason: 'Spam',
      });
    });

    it('should answer 404 when the task is deleted between the check and the write', async () => {
      prisma.task.findFirst.mockResolvedValueOnce({
        title: 'Clean the park',
        status: TaskStatus.PENDING,
        rejectionReason: null,
        host: userHost,
      });
      prisma.task.update.mockRejectedValue(prismaError('P2025'));

      await expectTaskNotFound(
        service.updateAdminTaskStatus('task-id', {
          status: AdminTaskModerationStatusV1.CONFIRMED,
        }),
      );
    });

    it('should let any other database error through', async () => {
      prisma.task.findFirst.mockResolvedValueOnce({
        title: 'Clean the park',
        status: TaskStatus.PENDING,
        rejectionReason: null,
        host: userHost,
      });
      prisma.task.update.mockRejectedValue(prismaError('P1001'));

      await expect(
        service.updateAdminTaskStatus('task-id', {
          status: AdminTaskModerationStatusV1.CONFIRMED,
        }),
      ).rejects.toMatchObject({ code: 'P1001' });
    });
    describe('notifying the organizers', () => {
      let loggerError: jest.SpyInstance;

      beforeEach(() => {
        loggerError = jest
          .spyOn(Logger.prototype, 'error')
          .mockImplementation(() => undefined);
      });

      afterEach(() => {
        loggerError.mockRestore();
      });

      const notifiedUserIds = (): string[] =>
        (
          notificationService.createNotification.mock.calls as [
            { userId: string },
          ][]
        ).map(([notification]) => notification.userId);

      it('should tell the hosting user that the task was approved', async () => {
        givenModerationRow({ status: TaskStatus.PENDING });

        await service.updateAdminTaskStatus('task-id', {
          status: AdminTaskModerationStatusV1.CONFIRMED,
        });

        expect(notificationService.createNotification).toHaveBeenCalledTimes(1);
        expect(notificationService.createNotification).toHaveBeenCalledWith({
          userId: 'host-user-id',
          type: NotificationType.TASK_VALIDATED,
          relatedId: 'task-id',
          entityType: EntityType.TASK,
          params: { taskTitle: 'Clean the park' },
          metadata: undefined,
        });
      });

      it('should tell the hosting user that the task was rejected, and why', async () => {
        givenModerationRow({ status: TaskStatus.PENDING });

        await service.updateAdminTaskStatus('task-id', {
          status: AdminTaskModerationStatusV1.REJECTED,
          description: '  Spam  ',
        });

        expect(notificationService.createNotification).toHaveBeenCalledWith({
          userId: 'host-user-id',
          type: NotificationType.TASK_REJECTED,
          relatedId: 'task-id',
          entityType: EntityType.TASK,
          params: { taskTitle: 'Clean the park' },
          metadata: { rejectionReason: 'Spam' },
        });
      });

      it('should tell every active admin and moderator of the hosting organization', async () => {
        givenModerationRow({
          status: TaskStatus.PENDING,
          host: {
            user: null,
            organization: {
              members: [{ userId: 'org-admin' }, { userId: 'org-moderator' }],
            },
          },
        });

        await service.updateAdminTaskStatus('task-id', {
          status: AdminTaskModerationStatusV1.CONFIRMED,
        });

        expect(notifiedUserIds()).toEqual(['org-admin', 'org-moderator']);
      });

      it('should pick the organization recipients in the same query that checks the task', async () => {
        givenModerationRow({ status: TaskStatus.PENDING });

        await service.updateAdminTaskStatus('task-id', {
          status: AdminTaskModerationStatusV1.CONFIRMED,
        });

        const [[query]] = prisma.task.findFirst.mock.calls as [
          [
            {
              select: {
                host: {
                  select: {
                    organization: {
                      select: { members: { where: unknown } };
                    };
                  };
                };
              };
            },
          ],
        ];

        expect(
          query.select.host.select.organization.select.members.where,
        ).toEqual({
          role: { in: [OrganizationRole.ADMIN, OrganizationRole.MODERATOR] },
          status: MembershipStatus.ACTIVE,
          deletedAt: null,
          user: { deletedAt: null },
        });
      });

      it.each([
        [
          'an organization with no active managers',
          { user: null, organization: { members: [] } },
        ],
        [
          'a deleted hosting user',
          {
            user: { id: 'host-user-id', deletedAt: new Date() },
            organization: null,
          },
        ],
        ['a host with neither', { user: null, organization: null }],
      ])('should notify nobody for %s', async (_label, host) => {
        givenModerationRow({ status: TaskStatus.PENDING, host });

        await expect(
          service.updateAdminTaskStatus('task-id', {
            status: AdminTaskModerationStatusV1.CONFIRMED,
          }),
        ).resolves.toMatchObject({ code: SuccessCode.TASK_STATUS_UPDATED });
        expect(notificationService.createNotification).not.toHaveBeenCalled();
      });

      it('should not repeat the news when an already confirmed task is confirmed again', async () => {
        givenModerationRow({ status: TaskStatus.CREATED });

        await service.updateAdminTaskStatus('task-id', {
          status: AdminTaskModerationStatusV1.CONFIRMED,
        });

        expect(prisma.task.update).toHaveBeenCalled();
        expect(notificationService.createNotification).not.toHaveBeenCalled();
      });

      it('should not repeat the news when a task is rejected again for the same reason', async () => {
        givenModerationRow({
          status: TaskStatus.REJECTED,
          rejectionReason: 'Spam',
        });

        await service.updateAdminTaskStatus('task-id', {
          status: AdminTaskModerationStatusV1.REJECTED,
          description: ' Spam ',
        });

        expect(notificationService.createNotification).not.toHaveBeenCalled();
      });

      it('should tell the organizer about a new reason for a task that stays rejected', async () => {
        givenModerationRow({
          status: TaskStatus.REJECTED,
          rejectionReason: 'Spam',
        });

        await service.updateAdminTaskStatus('task-id', {
          status: AdminTaskModerationStatusV1.REJECTED,
          description: 'Wrong address',
        });

        expect(notificationService.createNotification).toHaveBeenCalledWith(
          expect.objectContaining({
            metadata: { rejectionReason: 'Wrong address' },
          }),
        );
      });

      it('should tell the organizer when a rejected task is confirmed after all', async () => {
        givenModerationRow({
          status: TaskStatus.REJECTED,
          rejectionReason: 'Spam',
        });

        await service.updateAdminTaskStatus('task-id', {
          status: AdminTaskModerationStatusV1.CONFIRMED,
        });

        expect(notificationService.createNotification).toHaveBeenCalledWith(
          expect.objectContaining({ type: NotificationType.TASK_VALIDATED }),
        );
      });

      it.each([
        ['200 characters as they are', 'T'.repeat(200), 'T'.repeat(200)],
        [
          'a longer one cut to 200 with an ellipsis',
          'T'.repeat(250),
          `${'T'.repeat(199)}…`,
        ],
      ])(
        'should fit the task title into the notification: %s',
        async (_label, title, expected) => {
          givenModerationRow({ status: TaskStatus.PENDING });
          prisma.task.findFirst.mockReset();
          prisma.task.findFirst
            .mockResolvedValueOnce({
              title,
              status: TaskStatus.PENDING,
              rejectionReason: null,
              host: userHost,
            })
            .mockResolvedValueOnce(taskRow);

          await service.updateAdminTaskStatus('task-id', {
            status: AdminTaskModerationStatusV1.CONFIRMED,
          });

          expect(notificationService.createNotification).toHaveBeenCalledWith(
            expect.objectContaining({ params: { taskTitle: expected } }),
          );
        },
      );

      it('should notify only after the decision is saved', async () => {
        givenModerationRow({ status: TaskStatus.PENDING });

        await service.updateAdminTaskStatus('task-id', {
          status: AdminTaskModerationStatusV1.CONFIRMED,
        });

        expect(prisma.task.update.mock.invocationCallOrder[0]).toBeLessThan(
          notificationService.createNotification.mock.invocationCallOrder[0],
        );
      });

      it('should notify nobody when the task is missing', async () => {
        prisma.task.findFirst.mockResolvedValue(null);

        await expectTaskNotFound(
          service.updateAdminTaskStatus('task-id', {
            status: AdminTaskModerationStatusV1.CONFIRMED,
          }),
        );
        expect(notificationService.createNotification).not.toHaveBeenCalled();
      });

      it('should notify nobody when the decision is refused', async () => {
        givenModerationRow({ status: TaskStatus.COMPLETED });

        await service
          .updateAdminTaskStatus('task-id', {
            status: AdminTaskModerationStatusV1.CONFIRMED,
          })
          .catch(() => undefined);
        givenModerationRow({ status: TaskStatus.PENDING });
        await service
          .updateAdminTaskStatus('task-id', {
            status: AdminTaskModerationStatusV1.REJECTED,
          })
          .catch(() => undefined);

        expect(notificationService.createNotification).not.toHaveBeenCalled();
      });

      it('should still answer the saved decision when a notification fails, and log it', async () => {
        givenModerationRow({
          status: TaskStatus.PENDING,
          host: {
            user: null,
            organization: {
              members: [{ userId: 'org-admin' }, { userId: 'org-moderator' }],
            },
          },
        });
        notificationService.createNotification
          .mockRejectedValueOnce(new Error('title too long'))
          .mockResolvedValueOnce({});

        await expect(
          service.updateAdminTaskStatus('task-id', {
            status: AdminTaskModerationStatusV1.CONFIRMED,
          }),
        ).resolves.toMatchObject({ code: SuccessCode.TASK_STATUS_UPDATED });
        expect(notificationService.createNotification).toHaveBeenCalledTimes(2);
        expect(loggerError).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('deleteAdminTask', () => {
    it('should soft-delete only a live task', async () => {
      prisma.task.update.mockResolvedValue({ id: 'task-id' });

      const result = await service.deleteAdminTask('task-id');

      const { where, data } = lastUpdate() as {
        where: unknown;
        data: { deletedAt: unknown };
      };

      expect(where).toEqual({ id: 'task-id', deletedAt: null });
      expect(data.deletedAt).toBeInstanceOf(Date);
      expect(result).toEqual({
        status: 'success',
        code: SuccessCode.TASK_DELETED,
        data: { id: 'task-id' },
      });
    });

    it('should answer 404 for a missing or already deleted task', async () => {
      prisma.task.update.mockRejectedValue(prismaError('P2025'));

      await expectTaskNotFound(service.deleteAdminTask('task-id'));
    });

    it('should let any other database error through', async () => {
      prisma.task.update.mockRejectedValue(prismaError('P1001'));

      await expect(service.deleteAdminTask('task-id')).rejects.toMatchObject({
        code: 'P1001',
      });
    });
  });
});
