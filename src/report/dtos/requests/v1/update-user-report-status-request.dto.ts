import { UserReportStatus } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { UpdateUserReportStatusDataV1 } from 'src/report/interfaces/report';

const updateUserReportStatusRequestSchemaV1 = z.object({
  status: z
    .enum(UserReportStatus)
    .describe(
      'New status. Any transition is allowed, including back to `PENDING`. Nothing else in the report changes.',
    ),
});

export class UpdateUserReportStatusRequestDtoV1
  extends createZodDto(updateUserReportStatusRequestSchemaV1)
  implements UpdateUserReportStatusDataV1 {}
