import { HttpStatus, Injectable } from '@nestjs/common';
import {
  BlockType,
  Prisma,
  UserReportReason,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { ErrorCode } from '@shared/constants/api-codes';
import { V1ApiException } from '@shared/exceptions/v1-api.exception';
import { ReportMapperV1 } from 'src/report/mappers/v1/report.mapper';
import {
  CreateUserReportDataV1,
  ReportTargetUserRowV1,
  UserReportResponseV1,
} from 'src/report/interfaces/report';

@Injectable()
export class ReportServiceV1 {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reportMapper: ReportMapperV1,
  ) {}

  async createUserReport(
    authorUserId: string,
    data: CreateUserReportDataV1,
  ): Promise<UserReportResponseV1> {
    const { targetUserId, reason } = data;

    // NOTE: the DTO already refuses an unknown reason; this guards callers that bypass HTTP validation, where
    // Prisma would fail with a 500 instead.
    if (!Object.values(UserReportReason).includes(reason)) {
      throw new V1ApiException(
        HttpStatus.BAD_REQUEST,
        'Invalid report reason',
        ErrorCode.USER_REPORT_REASON_INVALID,
      );
    }

    if (targetUserId === authorUserId) {
      throw new V1ApiException(
        HttpStatus.BAD_REQUEST,
        'You cannot report yourself',
        ErrorCode.USER_REPORT_SELF_FORBIDDEN,
      );
    }

    const targetUser = await this.prisma.user.findFirst({
      where: { id: targetUserId, deletedAt: null },
      select: {
        id: true,
        status: true,
        ban: { select: { banType: true, banExpiresAt: true } },
      },
    });

    if (!targetUser) {
      throw this.userNotFoundException();
    }

    if (this.isUserBanActive(targetUser)) {
      throw new V1ApiException(
        HttpStatus.BAD_REQUEST,
        'This user is banned and cannot be reported',
        ErrorCode.USER_REPORT_TARGET_BANNED,
      );
    }

    try {
      const userReport = await this.prisma.userReport.create({
        data: { authorUserId, targetUserId, reason },
        select: {
          id: true,
          authorUserId: true,
          targetUserId: true,
          status: true,
          reason: true,
          createdAt: true,
        },
      });

      return this.reportMapper.toUserReportCreatedResponse(userReport);
    } catch (error) {
      // NOTE: P2003 — a user was hard-deleted between the lookup and the insert (v1 `DELETE profile`).
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw this.userNotFoundException();
      }

      throw error;
    }
  }

  // NOTE: the same rule as `AuthServiceV1.isUserStillBanned`, but read-only: an expired temporary ban counts as
  // lifted here and is cleared by the auth flow on the user's next request, never by a report.
  private isUserBanActive(user: ReportTargetUserRowV1): boolean {
    const { status, ban } = user;

    if (status !== UserStatus.BANNED) {
      return false;
    }

    if (
      ban === null ||
      ban.banType === BlockType.PERMANENT ||
      ban.banExpiresAt === null
    ) {
      return true;
    }

    return new Date() <= ban.banExpiresAt;
  }

  private userNotFoundException(): V1ApiException {
    return new V1ApiException(
      HttpStatus.NOT_FOUND,
      'User not found',
      ErrorCode.USER_NOT_FOUND,
    );
  }
}
