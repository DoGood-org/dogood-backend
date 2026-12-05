import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { ErrorCode, SuccessCode } from '@shared/constants/api-codes';
import { V1ApiException } from '@shared/exceptions/v1-api.exception';
import { ReportMapperV1 } from 'src/report/mappers/v1/report.mapper';
import {
  AdminUserReportResponseV1,
  AdminUserReportsParamsV1,
  AdminUserReportsResponseV1,
  UpdateUserReportStatusDataV1,
} from 'src/report/interfaces/report';

@Injectable()
export class AdminReportServiceV1 {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reportMapper: ReportMapperV1,
  ) {}

  // NOTE: reports stay listed when their users are soft-deleted; only a hard user delete removes them (cascade).
  async getAdminUserReports(
    params: AdminUserReportsParamsV1,
  ): Promise<AdminUserReportsResponseV1> {
    const { page = 1, limit = 20 } = params;
    const where: Prisma.UserReportWhereInput = { deletedAt: null };

    const [total, reports] = await this.prisma.$transaction([
      this.prisma.userReport.count({ where }),
      this.prisma.userReport.findMany({
        where,
        orderBy: [
          { createdAt: Prisma.SortOrder.desc },
          { id: Prisma.SortOrder.asc },
        ],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          reason: true,
          status: true,
          createdAt: true,
          authorUser: {
            select: {
              id: true,
              name: true,
              userProfile: { select: { avatar: true } },
            },
          },
          targetUser: {
            select: {
              id: true,
              name: true,
              userProfile: { select: { avatar: true } },
            },
          },
        },
      }),
    ]);

    return this.reportMapper.toAdminUserReportsResponse(
      reports,
      total,
      page,
      limit,
    );
  }

  async getAdminUserReport(id: string): Promise<AdminUserReportResponseV1> {
    const report = await this.prisma.userReport.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        reason: true,
        status: true,
        createdAt: true,
        authorUser: {
          select: {
            id: true,
            name: true,
            email: true,
            userProfile: { select: { avatar: true } },
          },
        },
        targetUser: {
          select: {
            id: true,
            name: true,
            email: true,
            userProfile: { select: { avatar: true } },
          },
        },
      },
    });

    if (!report) {
      throw this.userReportNotFoundException();
    }

    return this.reportMapper.toAdminUserReportResponse(
      report,
      SuccessCode.USER_REPORT_RETRIEVED,
    );
  }

  async updateAdminUserReportStatus(
    id: string,
    data: UpdateUserReportStatusDataV1,
  ): Promise<AdminUserReportResponseV1> {
    const { status } = data;

    try {
      const report = await this.prisma.userReport.update({
        where: { id, deletedAt: null },
        data: { status },
        select: {
          id: true,
          reason: true,
          status: true,
          createdAt: true,
          authorUser: {
            select: {
              id: true,
              name: true,
              email: true,
              userProfile: { select: { avatar: true } },
            },
          },
          targetUser: {
            select: {
              id: true,
              name: true,
              email: true,
              userProfile: { select: { avatar: true } },
            },
          },
        },
      });

      return this.reportMapper.toAdminUserReportResponse(
        report,
        SuccessCode.USER_REPORT_STATUS_UPDATED,
      );
    } catch (error) {
      // NOTE: P2025 — no live report with this id (missing, soft-deleted, or removed with its user).
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw this.userReportNotFoundException();
      }

      throw error;
    }
  }

  private userReportNotFoundException(): V1ApiException {
    return new V1ApiException(
      HttpStatus.NOT_FOUND,
      'Report not found',
      ErrorCode.USER_REPORT_NOT_FOUND,
    );
  }
}
