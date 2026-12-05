import { UserReportReason, UserReportStatus } from '@prisma/client';
import { SuccessCode } from '@shared/constants/api-codes';
import { JsonSerialized } from '@shared/types/json-serialized';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  AdminUserReportResponseV1,
  AdminUserReportsResponseV1,
} from 'src/report/interfaces/report';

const adminReportUserSchemaV1 = z.object({
  id: z.string(),
  name: z.string(),
  avatar: z
    .string()
    .nullable()
    .describe('Profile avatar URL; null when the user has none.'),
});

const adminReportUserDetailsSchemaV1 = adminReportUserSchemaV1.extend({
  email: z.string(),
});

const adminUserReportsResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.USER_REPORTS_RETRIEVED),
  data: z.object({
    reports: z.array(
      z.object({
        id: z.string(),
        reportedUser: adminReportUserSchemaV1.describe('The reported user.'),
        reportedBy: adminReportUserSchemaV1.describe(
          'The author of the report.',
        ),
        reason: z.enum(UserReportReason),
        status: z.enum(UserReportStatus),
        date: z.iso.datetime().describe('When the report was created.'),
      }),
    ),
  }),
  pagination: z.object({
    total: z.number().int(),
    page: z.number().int(),
    limit: z.number().int(),
    totalPages: z.number().int(),
    hasNextPage: z.boolean(),
    hasPreviousPage: z.boolean(),
  }),
});

const adminUserReportSchemaV1 = z.object({
  id: z.string(),
  reportedUser: adminReportUserDetailsSchemaV1.describe('The reported user.'),
  reportedBy: adminReportUserDetailsSchemaV1.describe(
    'The author of the report.',
  ),
  reason: z.enum(UserReportReason),
  status: z.enum(UserReportStatus),
  date: z.iso.datetime().describe('When the report was created.'),
});

const getAdminUserReportResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.USER_REPORT_RETRIEVED),
  data: adminUserReportSchemaV1,
});

const updateAdminUserReportStatusResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.USER_REPORT_STATUS_UPDATED),
  data: adminUserReportSchemaV1,
});

export class AdminUserReportsResponseDtoV1
  extends createZodDto(adminUserReportsResponseSchemaV1)
  implements JsonSerialized<AdminUserReportsResponseV1> {}

export class GetAdminUserReportResponseDtoV1
  extends createZodDto(getAdminUserReportResponseSchemaV1)
  implements JsonSerialized<AdminUserReportResponseV1> {}

export class UpdateAdminUserReportStatusResponseDtoV1
  extends createZodDto(updateAdminUserReportStatusResponseSchemaV1)
  implements JsonSerialized<AdminUserReportResponseV1> {}
