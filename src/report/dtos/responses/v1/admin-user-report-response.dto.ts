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
  avatar: z.string().nullable(),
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
        reportedUser: adminReportUserSchemaV1,
        reportedBy: adminReportUserSchemaV1,
        reason: z.enum(UserReportReason),
        status: z.enum(UserReportStatus),
        date: z.iso.datetime(),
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

const adminUserReportResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.enum([
    SuccessCode.USER_REPORT_RETRIEVED,
    SuccessCode.USER_REPORT_STATUS_UPDATED,
  ]),
  data: z.object({
    id: z.string(),
    reportedUser: adminReportUserDetailsSchemaV1,
    reportedBy: adminReportUserDetailsSchemaV1,
    reason: z.enum(UserReportReason),
    status: z.enum(UserReportStatus),
    date: z.iso.datetime(),
  }),
});

export class AdminUserReportsResponseDtoV1
  extends createZodDto(adminUserReportsResponseSchemaV1)
  implements JsonSerialized<AdminUserReportsResponseV1> {}

export class AdminUserReportResponseDtoV1
  extends createZodDto(adminUserReportResponseSchemaV1)
  implements JsonSerialized<AdminUserReportResponseV1> {}
