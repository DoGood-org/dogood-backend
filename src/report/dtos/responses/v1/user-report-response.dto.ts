import { UserReportReason, UserReportStatus } from '@prisma/client';
import { SuccessCode } from '@shared/constants/api-codes';
import { JsonSerialized } from '@shared/types/json-serialized';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { UserReportResponseV1 } from 'src/report/interfaces/report';

const userReportResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.USER_REPORT_CREATED),
  data: z.object({
    id: z.string(),
    authorUserId: z.string(),
    targetUserId: z.string(),
    status: z.enum(UserReportStatus),
    reason: z.enum(UserReportReason),
    createdAt: z.iso.datetime(),
  }),
});

export class UserReportResponseDtoV1
  extends createZodDto(userReportResponseSchemaV1)
  implements JsonSerialized<UserReportResponseV1> {}
