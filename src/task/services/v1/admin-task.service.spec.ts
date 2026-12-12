import { HttpStatus } from '@nestjs/common';
import { CategoryType, HostType, Prisma, TaskStatus } from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { ErrorCode, SuccessCode } from '@shared/constants/api-codes';
import { V1ApiException } from '@shared/exceptions/v1-api.exception';
import {
  AdminTaskModerationStatusV1,
  AdminTaskRowV1,
} from 'src/task/interfaces/task';
import { AdminTaskMapperV1 } from 'src/task/mappers/v1/admin-task.mapper';
import { AdminTaskServiceV1 } from 'src/task/services/v1/admin-task.service';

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
  const service = new AdminTaskServiceV1(
    prisma as unknown as PrismaService,
    new AdminTaskMapperV1(),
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
    const givenTaskInStatus = (status: TaskStatus): void => {
      prisma.task.findFirst
        .mockResolvedValueOnce({ status })
        .mockResolvedValueOnce({ ...taskRow, status });
      prisma.task.update.mockResolvedValue({ id: 'task-id' });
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
      expect(prisma.task.findFirst).toHaveBeenCalledWith({
        where: { id: 'missing-id', deletedAt: null },
        select: { status: true },
      });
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
      prisma.task.findFirst
        .mockResolvedValueOnce({ status: TaskStatus.PENDING })
        .mockResolvedValueOnce({
          ...taskRow,
          status: TaskStatus.REJECTED,
          rejectionReason: 'Spam',
        });
      prisma.task.update.mockResolvedValue({ id: 'task-id' });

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
        status: TaskStatus.PENDING,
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
        status: TaskStatus.PENDING,
      });
      prisma.task.update.mockRejectedValue(prismaError('P1001'));

      await expect(
        service.updateAdminTaskStatus('task-id', {
          status: AdminTaskModerationStatusV1.CONFIRMED,
        }),
      ).rejects.toMatchObject({ code: 'P1001' });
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
