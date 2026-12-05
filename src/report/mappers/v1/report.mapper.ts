import { Injectable } from '@nestjs/common';
import { SuccessCode } from '@shared/constants/api-codes';
import {
  AdminReportUserDetailsRowV1,
  AdminReportUserDetailsV1,
  AdminReportUserRowV1,
  AdminReportUserV1,
  AdminUserReportListItemV1,
  AdminUserReportListRowV1,
  AdminUserReportResponseV1,
  AdminUserReportRowV1,
  AdminUserReportsResponseV1,
  UserReportResponseV1,
  UserReportV1,
} from 'src/report/interfaces/report';

@Injectable()
export class ReportMapperV1 {
  toUserReportCreatedResponse(userReport: UserReportV1): UserReportResponseV1 {
    return {
      status: 'success',
      code: SuccessCode.USER_REPORT_CREATED,
      data: userReport,
    };
  }

  toAdminUserReportsResponse(
    rows: AdminUserReportListRowV1[],
    total: number,
    page: number,
    limit: number,
  ): AdminUserReportsResponseV1 {
    const totalPages = Math.ceil(total / limit);

    return {
      status: 'success',
      code: SuccessCode.USER_REPORTS_RETRIEVED,
      data: { reports: rows.map((row) => this.toAdminUserReportListItem(row)) },
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  toAdminUserReportResponse(
    row: AdminUserReportRowV1,
    code: AdminUserReportResponseV1['code'],
  ): AdminUserReportResponseV1 {
    const { id, reason, status, createdAt, authorUser, targetUser } = row;

    return {
      status: 'success',
      code,
      data: {
        id,
        reportedUser: this.toAdminReportUserDetails(targetUser),
        reportedBy: this.toAdminReportUserDetails(authorUser),
        reason,
        status,
        date: createdAt,
      },
    };
  }

  toAdminUserReportListItem(
    row: AdminUserReportListRowV1,
  ): AdminUserReportListItemV1 {
    const { id, reason, status, createdAt, authorUser, targetUser } = row;

    return {
      id,
      reportedUser: this.toAdminReportUser(targetUser),
      reportedBy: this.toAdminReportUser(authorUser),
      reason,
      status,
      date: createdAt,
    };
  }

  toAdminReportUser(row: AdminReportUserRowV1): AdminReportUserV1 {
    const { id, name, userProfile } = row;

    return { id, name, avatar: userProfile?.avatar || null };
  }

  toAdminReportUserDetails(
    row: AdminReportUserDetailsRowV1,
  ): AdminReportUserDetailsV1 {
    const { email } = row;

    return { ...this.toAdminReportUser(row), email };
  }
}
