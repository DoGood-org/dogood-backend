import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { AdminUserReportsParamsV1 } from 'src/report/interfaces/report';

const getAdminUserReportsRequestSchemaV1 = z.object({
  page: z.coerce
    .number()
    .int()
    .min(1)
    .optional()
    .describe('Page number, from 1. Default 1.'),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(20)
    .optional()
    .describe('Reports per page, 1..20. Default 20.'),
});

export class GetAdminUserReportsRequestDtoV1
  extends createZodDto(getAdminUserReportsRequestSchemaV1)
  implements AdminUserReportsParamsV1 {}
