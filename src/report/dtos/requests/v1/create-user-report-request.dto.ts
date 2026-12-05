import { UserReportReason } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { CreateUserReportDataV1 } from 'src/report/interfaces/report';

const createUserReportRequestSchemaV1 = z.object({
  targetUserId: z.uuid(),
  reason: z.enum(UserReportReason),
});

export class CreateUserReportRequestDtoV1
  extends createZodDto(createUserReportRequestSchemaV1)
  implements CreateUserReportDataV1 {}
