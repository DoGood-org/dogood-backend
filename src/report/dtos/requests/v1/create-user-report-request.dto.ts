import { UserReportReason } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { CreateUserReportDataV1 } from 'src/report/interfaces/report';

const createUserReportRequestSchemaV1 = z.object({
  targetUserId: z
    .uuid()
    .describe(
      'Id of the user being reported. Must be an active account: not deleted, not under a ban in force, not yourself.',
    ),
  reason: z
    .enum(UserReportReason)
    .describe(
      '`ADULT_CONTENT_PHOTO` — 18+ photo; `INAPPROPRIATE_NICKNAME` — unacceptable nickname; ' +
        '`PROFANE_DESCRIPTION` — profanity in the profile description.',
    ),
});

export class CreateUserReportRequestDtoV1
  extends createZodDto(createUserReportRequestSchemaV1)
  implements CreateUserReportDataV1 {}
