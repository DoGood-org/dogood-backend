import {
  BlockType,
  UserReportReason,
  UserReportStatus,
  UserStatus,
} from '@prisma/client';
import { SuccessCode } from '@shared/constants/api-codes';

export interface CreateUserReportDataV1 {
  targetUserId: string;
  reason: UserReportReason;
}

export interface UserReportV1 {
  id: string;
  authorUserId: string;
  targetUserId: string;
  status: UserReportStatus;
  reason: UserReportReason;
  createdAt: Date;
}

export interface UserReportResponseV1 {
  status: 'success';
  code: SuccessCode.USER_REPORT_CREATED;
  data: UserReportV1;
}

export interface ReportTargetUserRowV1 {
  id: string;
  status: UserStatus;
  ban: { banType: BlockType; banExpiresAt: Date | null } | null;
}

// ---------- admin ----------

export interface AdminUserReportsParamsV1 {
  page?: number;
  limit?: number;
}

export interface UpdateUserReportStatusDataV1 {
  status: UserReportStatus;
}

export interface AdminReportUserRowV1 {
  id: string;
  name: string;
  userProfile: { avatar: string | null } | null;
}

export interface AdminReportUserDetailsRowV1 extends AdminReportUserRowV1 {
  email: string;
}

export interface AdminUserReportListRowV1 {
  id: string;
  reason: UserReportReason;
  status: UserReportStatus;
  createdAt: Date;
  authorUser: AdminReportUserRowV1;
  targetUser: AdminReportUserRowV1;
}

export interface AdminUserReportRowV1 {
  id: string;
  reason: UserReportReason;
  status: UserReportStatus;
  createdAt: Date;
  authorUser: AdminReportUserDetailsRowV1;
  targetUser: AdminReportUserDetailsRowV1;
}

export interface AdminReportUserV1 {
  id: string;
  name: string;
  avatar: string | null;
}

export interface AdminReportUserDetailsV1 extends AdminReportUserV1 {
  email: string;
}

export interface AdminUserReportListItemV1 {
  id: string;
  reportedUser: AdminReportUserV1;
  reportedBy: AdminReportUserV1;
  reason: UserReportReason;
  status: UserReportStatus;
  date: Date;
}

export interface AdminUserReportV1 {
  id: string;
  reportedUser: AdminReportUserDetailsV1;
  reportedBy: AdminReportUserDetailsV1;
  reason: UserReportReason;
  status: UserReportStatus;
  date: Date;
}

export interface AdminUserReportsPaginationV1 {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface AdminUserReportsResponseV1 {
  status: 'success';
  code: SuccessCode.USER_REPORTS_RETRIEVED;
  data: { reports: AdminUserReportListItemV1[] };
  pagination: AdminUserReportsPaginationV1;
}

export interface AdminUserReportResponseV1 {
  status: 'success';
  code:
    SuccessCode.USER_REPORT_RETRIEVED | SuccessCode.USER_REPORT_STATUS_UPDATED;
  data: AdminUserReportV1;
}
