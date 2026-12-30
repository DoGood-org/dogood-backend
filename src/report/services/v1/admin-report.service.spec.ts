import { HttpStatus } from '@nestjs/common';
import { Prisma, UserReportReason, UserReportStatus } from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { ErrorCode, SuccessCode } from '@shared/constants/api-codes';
import { V1ApiException } from '@shared/exceptions/v1-api.exception';
import { ReportMapperV1 } from 'src/report/mappers/v1/report.mapper';
import { AdminReportServiceV1 } from 'src/report/services/v1/admin-report.service';
import { AdminUserServiceV1 } from 'src/user/services/v1/admin-user.service';

describe('AdminReportServiceV1', () => {
  const prisma = {
    $transaction: jest.fn(),
    userReport: {
      count: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };
  const adminUserService = { assertAdminUserExists: jest.fn() };
  const service = new AdminReportServiceV1(
    prisma as unknown as PrismaService,
    new ReportMapperV1(),
    adminUserService as unknown as AdminUserServiceV1,
  );

  const author = {
    id: 'author-id',
    name: 'Alice Author',
    email: 'alice@example.com',
    userProfile: { avatar: 'https://cdn/alice.png' },
  };
  const target = {
    id: 'target-id',
    name: 'Tom Target',
    email: 'tom@example.com',
    userProfile: { avatar: 'https://cdn/tom.png' },
  };
  const createdAt = new Date('2026-12-05T10:00:00Z');
  const reportRow = {
    id: 'report-id',
    reason: UserReportReason.INAPPROPRIATE_NICKNAME,
    status: UserReportStatus.PENDING,
    createdAt,
    authorUser: author,
    targetUser: target,
  };

  const prismaError = (code: string): Prisma.PrismaClientKnownRequestError =>
    new Prisma.PrismaClientKnownRequestError(code, {
      code,
      clientVersion: 'test',
    });

  const expectReportNotFound = async (
    promise: Promise<unknown>,
  ): Promise<void> => {
    const error: unknown = await promise.catch((e: unknown) => e);

    expect(error).toBeInstanceOf(V1ApiException);
    expect((error as V1ApiException).getStatus()).toBe(HttpStatus.NOT_FOUND);
    expect((error as V1ApiException).getResponse()).toMatchObject({
      status: 'error',
      statusCode: HttpStatus.NOT_FOUND,
      code: ErrorCode.USER_REPORT_NOT_FOUND,
      message: 'Report not found',
    });
  };

  const givenReportPage = (rows: unknown[], total: number): void => {
    prisma.userReport.count.mockReturnValue('count-query');
    prisma.userReport.findMany.mockReturnValue('list-query');
    prisma.$transaction.mockResolvedValue([total, rows]);
  };

  const lastListQuery = (): Record<string, unknown> => {
    const [[query]] = prisma.userReport.findMany.mock.calls as [
      [Record<string, unknown>],
    ];

    return query;
  };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  describe('getAdminReportsByUserId', () => {
    it('should list and count the live reports about the user and by the user', async () => {
      givenReportPage([reportRow], 1);

      const result = await service.getAdminReportsByUserId('target-id', {
        page: 1,
        limit: 5,
      });
      const [[countQuery]] = prisma.userReport.count.mock.calls as [
        [{ where: unknown }],
      ];

      expect(adminUserService.assertAdminUserExists).toHaveBeenCalledWith(
        'target-id',
      );
      expect(lastListQuery()).toMatchObject({
        where: {
          OR: [{ targetUserId: 'target-id' }, { authorUserId: 'target-id' }],
          deletedAt: null,
        },
        skip: 0,
        take: 5,
      });
      expect(countQuery.where).toEqual(lastListQuery().where);
      expect(result.data.reports.map(({ id }) => id)).toEqual(['report-id']);
    });

    it('should read nothing and pass the 404 on for a missing or deleted user', async () => {
      const failure = new Error('user not found');
      adminUserService.assertAdminUserExists.mockRejectedValue(failure);

      await expect(
        service.getAdminReportsByUserId('target-id', {}),
      ).rejects.toBe(failure);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('getAdminUserReports', () => {
    describe('the list query', () => {
      it('should put the newest reports first, with a stable order for equal dates', async () => {
        givenReportPage([], 0);

        await service.getAdminUserReports({});

        expect(lastListQuery().orderBy).toEqual([
          { createdAt: Prisma.SortOrder.desc },
          { id: Prisma.SortOrder.asc },
        ]);
      });

      it('should hide deleted reports from both the page and the total', async () => {
        givenReportPage([], 0);

        await service.getAdminUserReports({});

        const [[countQuery]] = prisma.userReport.count.mock.calls as [
          [{ where: unknown }],
        ];

        expect(lastListQuery().where).toEqual({ deletedAt: null });
        expect(countQuery.where).toEqual({ deletedAt: null });
      });

      it('should read the page and the total in one transaction', async () => {
        givenReportPage([], 0);

        await service.getAdminUserReports({});

        expect(prisma.$transaction).toHaveBeenCalledWith([
          'count-query',
          'list-query',
        ]);
      });

      it('should never read user emails for the list', async () => {
        givenReportPage([], 0);

        await service.getAdminUserReports({});

        expect(JSON.stringify(lastListQuery().select)).not.toContain('email');
      });

      it.each([
        ['defaults to the first page of 20', {}, 0, 20],
        ['page 1', { page: 1, limit: 10 }, 0, 10],
        ['page 3 of 5', { page: 3, limit: 5 }, 10, 5],
        ['the default limit on page 2', { page: 2 }, 20, 20],
      ])(
        'should skip and take the right rows: %s',
        async (_label, params, skip, take) => {
          givenReportPage([], 0);

          await service.getAdminUserReports(params);

          expect(lastListQuery()).toMatchObject({ skip, take });
        },
      );
    });

    describe('the answer', () => {
      it('should show the reported user and the author the right way round, dated by creation', async () => {
        givenReportPage([reportRow], 1);

        const result = await service.getAdminUserReports({});

        expect(result.data.reports).toEqual([
          {
            id: 'report-id',
            reportedUser: {
              id: 'target-id',
              name: 'Tom Target',
              avatar: 'https://cdn/tom.png',
            },
            reportedBy: {
              id: 'author-id',
              name: 'Alice Author',
              avatar: 'https://cdn/alice.png',
            },
            reason: UserReportReason.INAPPROPRIATE_NICKNAME,
            status: UserReportStatus.PENDING,
            date: createdAt,
          },
        ]);
      });

      it.each([
        ['no profile', null],
        ['a profile without an avatar', { avatar: null }],
        ['an empty avatar', { avatar: '' }],
      ])('should answer avatar null for %s', async (_label, userProfile) => {
        givenReportPage(
          [{ ...reportRow, targetUser: { ...target, userProfile } }],
          1,
        );

        const result = await service.getAdminUserReports({});

        expect(result.data.reports[0].reportedUser.avatar).toBeNull();
      });

      it('should keep the order the database returned', async () => {
        const older = { ...reportRow, id: 'older' };
        const newer = { ...reportRow, id: 'newer' };

        givenReportPage([newer, older], 2);

        const result = await service.getAdminUserReports({});

        expect(result.data.reports.map(({ id }) => id)).toEqual([
          'newer',
          'older',
        ]);
      });

      it('should wrap the page in the v1 envelope', async () => {
        givenReportPage([], 0);

        const result = await service.getAdminUserReports({});

        expect(result).toMatchObject({
          status: 'success',
          code: SuccessCode.USER_REPORTS_RETRIEVED,
        });
      });

      it.each([
        [
          'no reports at all',
          { page: 1, limit: 20 },
          0,
          { totalPages: 0, hasNextPage: false, hasPreviousPage: false },
        ],
        [
          'a single partial page',
          { page: 1, limit: 20 },
          3,
          { totalPages: 1, hasNextPage: false, hasPreviousPage: false },
        ],
        [
          'the first of several pages',
          { page: 1, limit: 10 },
          25,
          { totalPages: 3, hasNextPage: true, hasPreviousPage: false },
        ],
        [
          'a middle page',
          { page: 2, limit: 10 },
          25,
          { totalPages: 3, hasNextPage: true, hasPreviousPage: true },
        ],
        [
          'the last page, filled exactly',
          { page: 2, limit: 10 },
          20,
          { totalPages: 2, hasNextPage: false, hasPreviousPage: true },
        ],
        [
          'a page past the end',
          { page: 5, limit: 10 },
          20,
          { totalPages: 2, hasNextPage: false, hasPreviousPage: true },
        ],
      ])(
        'should describe pagination for %s',
        async (_label, params, total, expected) => {
          givenReportPage([], total);

          const result = await service.getAdminUserReports(params);

          expect(result.pagination).toEqual({
            total,
            page: params.page,
            limit: params.limit,
            ...expected,
          });
        },
      );

      it('should report the default page and limit when none were asked for', async () => {
        givenReportPage([], 0);

        const result = await service.getAdminUserReports({});

        expect(result.pagination).toMatchObject({ page: 1, limit: 20 });
      });
    });
  });

  describe('getAdminUserReport', () => {
    it('should look the report up among those not deleted', async () => {
      prisma.userReport.findFirst.mockResolvedValue(reportRow);

      await service.getAdminUserReport('report-id');

      expect(prisma.userReport.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'report-id', deletedAt: null },
        }),
      );
    });

    it('should show both users with their emails, the right way round', async () => {
      prisma.userReport.findFirst.mockResolvedValue(reportRow);

      const result = await service.getAdminUserReport('report-id');

      expect(result).toEqual({
        status: 'success',
        code: SuccessCode.USER_REPORT_RETRIEVED,
        data: {
          id: 'report-id',
          reportedUser: {
            id: 'target-id',
            name: 'Tom Target',
            avatar: 'https://cdn/tom.png',
            email: 'tom@example.com',
          },
          reportedBy: {
            id: 'author-id',
            name: 'Alice Author',
            avatar: 'https://cdn/alice.png',
            email: 'alice@example.com',
          },
          reason: UserReportReason.INAPPROPRIATE_NICKNAME,
          status: UserReportStatus.PENDING,
          date: createdAt,
        },
      });
    });

    it('should answer avatar null for an author without a profile', async () => {
      prisma.userReport.findFirst.mockResolvedValue({
        ...reportRow,
        authorUser: { ...author, userProfile: null },
      });

      const result = await service.getAdminUserReport('report-id');

      expect(result.data.reportedBy.avatar).toBeNull();
    });

    it('should refuse a missing or deleted report with 404 USER_REPORT_NOT_FOUND', async () => {
      prisma.userReport.findFirst.mockResolvedValue(null);

      await expectReportNotFound(service.getAdminUserReport('missing-id'));
    });
  });

  describe('updateAdminUserReportStatus', () => {
    it.each(Object.values(UserReportStatus))(
      'should allow moving a report to %s',
      async (status: UserReportStatus) => {
        prisma.userReport.update.mockResolvedValue({ ...reportRow, status });

        const result = await service.updateAdminUserReportStatus('report-id', {
          status,
        });

        expect(result.data.status).toBe(status);
      },
    );

    it('should change only the status of a report that is not deleted', async () => {
      prisma.userReport.update.mockResolvedValue(reportRow);

      await service.updateAdminUserReportStatus('report-id', {
        status: UserReportStatus.REVIEWED,
      });

      expect(prisma.userReport.update).toHaveBeenCalledTimes(1);
      expect(prisma.userReport.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'report-id', deletedAt: null },
          data: { status: UserReportStatus.REVIEWED },
        }),
      );
    });

    it('should ignore anything but the status in the data it gets', async () => {
      prisma.userReport.update.mockResolvedValue(reportRow);

      await service.updateAdminUserReportStatus('report-id', {
        status: UserReportStatus.RESOLVED,
        reason: UserReportReason.ADULT_CONTENT_PHOTO,
        targetUserId: 'someone-else',
        deletedAt: new Date(),
      } as unknown as { status: UserReportStatus });

      const [[{ data }]] = prisma.userReport.update.mock.calls as [
        [{ data: unknown }],
      ];

      expect(data).toEqual({ status: UserReportStatus.RESOLVED });
    });

    it('should answer with the updated report in the detail shape', async () => {
      prisma.userReport.update.mockResolvedValue({
        ...reportRow,
        status: UserReportStatus.RESOLVED,
      });

      const result = await service.updateAdminUserReportStatus('report-id', {
        status: UserReportStatus.RESOLVED,
      });

      expect(result).toEqual({
        status: 'success',
        code: SuccessCode.USER_REPORT_STATUS_UPDATED,
        data: {
          id: 'report-id',
          reportedUser: {
            id: 'target-id',
            name: 'Tom Target',
            avatar: 'https://cdn/tom.png',
            email: 'tom@example.com',
          },
          reportedBy: {
            id: 'author-id',
            name: 'Alice Author',
            avatar: 'https://cdn/alice.png',
            email: 'alice@example.com',
          },
          reason: UserReportReason.INAPPROPRIATE_NICKNAME,
          status: UserReportStatus.RESOLVED,
          date: createdAt,
        },
      });
    });

    it('should refuse a missing or deleted report with 404 USER_REPORT_NOT_FOUND', async () => {
      prisma.userReport.update.mockRejectedValue(prismaError('P2025'));

      await expectReportNotFound(
        service.updateAdminUserReportStatus('missing-id', {
          status: UserReportStatus.REVIEWED,
        }),
      );
    });

    it.each([
      ['another Prisma error', prismaError('P2002')],
      ['an unknown error', new Error('connection lost')],
    ])(
      'should not disguise %s as a missing report',
      async (_label, failure) => {
        prisma.userReport.update.mockRejectedValue(failure);

        await expect(
          service.updateAdminUserReportStatus('report-id', {
            status: UserReportStatus.REVIEWED,
          }),
        ).rejects.toBe(failure);
      },
    );
  });
});
