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
