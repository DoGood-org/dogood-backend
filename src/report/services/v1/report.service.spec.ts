import { HttpStatus } from '@nestjs/common';
import {
  BlockType,
  Prisma,
  UserReportReason,
  UserReportStatus,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { ErrorCode, SuccessCode } from '@shared/constants/api-codes';
import { V1ApiException } from '@shared/exceptions/v1-api.exception';
import { CreateUserReportDataV1 } from 'src/report/interfaces/report';
import { ReportMapperV1 } from 'src/report/mappers/v1/report.mapper';
import { ReportServiceV1 } from 'src/report/services/v1/report.service';

describe('ReportServiceV1', () => {
  const prisma = {
    user: { findFirst: jest.fn(), update: jest.fn() },
    userReport: { create: jest.fn() },
  };
  const service = new ReportServiceV1(
    prisma as unknown as PrismaService,
    new ReportMapperV1(),
  );
  const authorUserId = '3f0c9a52-6f1e-4b8a-9d47-0c1e2f3a4b5c';
  const targetUserId = '7d3f1e7a-2b7c-4c1e-9f8a-1a2b3c4d5e6f';
  const createdReport = {
    id: 'report-id',
    authorUserId,
    targetUserId,
    status: UserReportStatus.PENDING,
    reason: UserReportReason.INAPPROPRIATE_NICKNAME,
    createdAt: new Date('2026-12-05T00:00:00Z'),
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

  const expectV1Error = (
    error: V1ApiException,
    statusCode: HttpStatus,
    code: ErrorCode,
    message: string,
  ): void => {
    expect(error.getStatus()).toBe(statusCode);
    expect(error.getResponse()).toMatchObject({
      status: 'error',
      statusCode,
      code,
      message,
    });
  };

  interface TargetBan {
    banType: BlockType;
    banExpiresAt: Date | null;
  }

  const givenTarget = (status: UserStatus, ban: TargetBan | null): void => {
    prisma.user.findFirst.mockResolvedValue({ id: targetUserId, status, ban });
  };

  const givenExistingTarget = (): void => {
    givenTarget(UserStatus.ACTIVE, null);
  };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  describe('createUserReport', () => {
    describe('a valid report', () => {
      it.each(Object.values(UserReportReason))(
        'should store a report with reason %s from the author on the target',
        async (reason: UserReportReason) => {
          givenExistingTarget();
          prisma.userReport.create.mockResolvedValue({
            ...createdReport,
            reason,
          });

          await service.createUserReport(authorUserId, {
            targetUserId,
            reason,
          });

          expect(prisma.userReport.create).toHaveBeenCalledTimes(1);
          expect(prisma.userReport.create).toHaveBeenCalledWith(
            expect.objectContaining({
              data: { authorUserId, targetUserId, reason },
            }),
          );
        },
      );

      it('should answer with the stored report in the v1 envelope', async () => {
        givenExistingTarget();
        prisma.userReport.create.mockResolvedValue(createdReport);

        const result = await service.createUserReport(authorUserId, {
          targetUserId,
          reason: UserReportReason.INAPPROPRIATE_NICKNAME,
        });

        expect(result).toEqual({
          status: 'success',
          code: SuccessCode.USER_REPORT_CREATED,
          data: createdReport,
        });
      });

      it('should never expose more than the report fields in the answer', async () => {
        givenExistingTarget();
        prisma.userReport.create.mockResolvedValue(createdReport);

        await service.createUserReport(authorUserId, {
          targetUserId,
          reason: UserReportReason.INAPPROPRIATE_NICKNAME,
        });

        expect(prisma.userReport.create).toHaveBeenCalledWith(
          expect.objectContaining({
            select: {
              id: true,
              authorUserId: true,
              targetUserId: true,
              status: true,
              reason: true,
              createdAt: true,
            },
          }),
        );
      });
    });

    describe('fields the client must not control', () => {
      // NOTE: simulates a body that slipped past validation with extra keys; the service must still trust
      // only the authenticated author and leave the status to the database default (PENDING).
      const tamperedData = {
        targetUserId,
        reason: UserReportReason.ADULT_CONTENT_PHOTO,
        authorUserId: 'someone-else-id',
        status: UserReportStatus.RESOLVED,
        id: 'chosen-id',
      } as unknown as CreateUserReportDataV1;

      it('should attribute the report to the authenticated author, not to one from the body', async () => {
        givenExistingTarget();
        prisma.userReport.create.mockResolvedValue(createdReport);

        await service.createUserReport(authorUserId, tamperedData);

        const [[{ data }]] = prisma.userReport.create.mock.calls as [
          [{ data: Record<string, unknown> }],
        ];

        expect(data.authorUserId).toBe(authorUserId);
      });

      it('should not let the body choose the status or the id of a new report', async () => {
        givenExistingTarget();
        prisma.userReport.create.mockResolvedValue(createdReport);

        await service.createUserReport(authorUserId, tamperedData);

        const [[{ data }]] = prisma.userReport.create.mock.calls as [
          [{ data: Record<string, unknown> }],
        ];

        expect(data).not.toHaveProperty('status');
        expect(data).not.toHaveProperty('id');
      });
    });

    describe('a reason that is not on the list', () => {
      it.each(['BORING_PROFILE', 'spam', '', undefined, null])(
        'should refuse %p with 400 USER_REPORT_REASON_INVALID before any query',
        async (reason) => {
          const error = await catchV1Exception(
            service.createUserReport(authorUserId, {
              targetUserId,
              reason,
            } as unknown as CreateUserReportDataV1),
          );

          expectV1Error(
            error,
            HttpStatus.BAD_REQUEST,
            ErrorCode.USER_REPORT_REASON_INVALID,
            'Invalid report reason',
          );
          expect(prisma.user.findFirst).not.toHaveBeenCalled();
          expect(prisma.userReport.create).not.toHaveBeenCalled();
        },
      );
    });

    describe('a report on yourself', () => {
      it.each(Object.values(UserReportReason))(
        'should be refused with 400 USER_REPORT_SELF_FORBIDDEN for reason %s',
        async (reason: UserReportReason) => {
          const error = await catchV1Exception(
            service.createUserReport(authorUserId, {
              targetUserId: authorUserId,
              reason,
            }),
          );

          expectV1Error(
            error,
            HttpStatus.BAD_REQUEST,
            ErrorCode.USER_REPORT_SELF_FORBIDDEN,
            'You cannot report yourself',
          );
        },
      );

      it('should store nothing', async () => {
        givenExistingTarget();

        await service
          .createUserReport(authorUserId, {
            targetUserId: authorUserId,
            reason: UserReportReason.PROFANE_DESCRIPTION,
          })
          .catch(() => undefined);

        expect(prisma.userReport.create).not.toHaveBeenCalled();
      });
    });

    describe('a target that is not an active account', () => {
      it('should look the target up among accounts that are not deleted', async () => {
        givenExistingTarget();
        prisma.userReport.create.mockResolvedValue(createdReport);

        await service.createUserReport(authorUserId, {
          targetUserId,
          reason: UserReportReason.PROFANE_DESCRIPTION,
        });

        expect(prisma.user.findFirst).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: targetUserId, deletedAt: null },
          }),
        );
      });

      it('should refuse a missing or soft-deleted target with 404 USER_NOT_FOUND and store nothing', async () => {
        prisma.user.findFirst.mockResolvedValue(null);

        const error = await catchV1Exception(
          service.createUserReport(authorUserId, {
            targetUserId,
            reason: UserReportReason.PROFANE_DESCRIPTION,
          }),
        );

        expectV1Error(
          error,
          HttpStatus.NOT_FOUND,
          ErrorCode.USER_NOT_FOUND,
          'User not found',
        );
        expect(prisma.userReport.create).not.toHaveBeenCalled();
      });

      it('should refuse with 404 USER_NOT_FOUND when the target is removed between the check and the insert', async () => {
        givenExistingTarget();
        prisma.userReport.create.mockRejectedValue(prismaError('P2003'));

        const error = await catchV1Exception(
          service.createUserReport(authorUserId, {
            targetUserId,
            reason: UserReportReason.PROFANE_DESCRIPTION,
          }),
        );

        expectV1Error(
          error,
          HttpStatus.NOT_FOUND,
          ErrorCode.USER_NOT_FOUND,
          'User not found',
        );
      });
    });

    describe('a banned target', () => {
      const now = new Date('2026-12-05T12:00:00Z');
      const hourAgo = new Date('2026-12-05T11:00:00Z');
      const inAWeek = new Date('2026-12-12T12:00:00Z');

      const reportTarget = (): Promise<unknown> =>
        service.createUserReport(authorUserId, {
          targetUserId,
          reason: UserReportReason.ADULT_CONTENT_PHOTO,
        });

      beforeEach(() => {
        jest.useFakeTimers({ now });
      });

      afterEach(() => {
        jest.useRealTimers();
      });

      it.each<[string, TargetBan | null]>([
        [
          'a temporary ban that has not expired',
          { banType: BlockType.ONE_WEEK, banExpiresAt: inAWeek },
        ],
        [
          'a temporary ban that expires this very moment',
          { banType: BlockType.THREE_DAYS, banExpiresAt: now },
        ],
        [
          'a permanent ban',
          { banType: BlockType.PERMANENT, banExpiresAt: null },
        ],
        [
          'a permanent ban that carries a past date',
          { banType: BlockType.PERMANENT, banExpiresAt: hourAgo },
        ],
        [
          'a custom ban without an end date',
          { banType: BlockType.CUSTOM, banExpiresAt: null },
        ],
        ['a banned status without ban details', null],
      ])(
        'should refuse with 400 USER_REPORT_TARGET_BANNED and store nothing for %s',
        async (_label, ban) => {
          givenTarget(UserStatus.BANNED, ban);

          const error = await catchV1Exception(reportTarget());

          expectV1Error(
            error,
            HttpStatus.BAD_REQUEST,
            ErrorCode.USER_REPORT_TARGET_BANNED,
            'This user is banned and cannot be reported',
          );
          expect(prisma.userReport.create).not.toHaveBeenCalled();
        },
      );

      it.each<[string, UserStatus, TargetBan | null]>([
        [
          'a temporary ban that has already expired',
          UserStatus.BANNED,
          { banType: BlockType.ONE_MONTH, banExpiresAt: hourAgo },
        ],
        [
          'an active account with a leftover ban record',
          UserStatus.ACTIVE,
          { banType: BlockType.PERMANENT, banExpiresAt: null },
        ],
      ])('should accept the report for %s', async (_label, status, ban) => {
        givenTarget(status, ban);
        prisma.userReport.create.mockResolvedValue(createdReport);

        await expect(reportTarget()).resolves.toMatchObject({
          code: SuccessCode.USER_REPORT_CREATED,
        });
        expect(prisma.userReport.create).toHaveBeenCalledTimes(1);
      });

      it('should leave lifting an expired ban to the auth flow', async () => {
        givenTarget(UserStatus.BANNED, {
          banType: BlockType.ONE_MONTH,
          banExpiresAt: hourAgo,
        });
        prisma.userReport.create.mockResolvedValue(createdReport);

        await reportTarget();

        expect(prisma.user.update).not.toHaveBeenCalled();
      });
    });

    describe('unexpected database failures', () => {
      it.each([
        [
          'a known Prisma error other than a broken reference',
          prismaError('P2002'),
        ],
        ['an unknown error', new Error('connection lost')],
      ])(
        'should not disguise %s as a missing user',
        async (_label, failure) => {
          givenExistingTarget();
          prisma.userReport.create.mockRejectedValue(failure);

          await expect(
            service.createUserReport(authorUserId, {
              targetUserId,
              reason: UserReportReason.ADULT_CONTENT_PHOTO,
            }),
          ).rejects.toBe(failure);
        },
      );

      it('should not disguise a failed target lookup as a missing user', async () => {
        const failure = new Error('connection lost');

        prisma.user.findFirst.mockRejectedValue(failure);

        await expect(
          service.createUserReport(authorUserId, {
            targetUserId,
            reason: UserReportReason.ADULT_CONTENT_PHOTO,
          }),
        ).rejects.toBe(failure);
        expect(prisma.userReport.create).not.toHaveBeenCalled();
      });
    });
  });
});
