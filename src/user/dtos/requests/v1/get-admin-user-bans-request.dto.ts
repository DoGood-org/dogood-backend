import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { AdminUserBansParamsV1 } from 'src/user/interfaces/user';

const getAdminUserBansRequestSchemaV1 = z.object({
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
    .describe('Bans per page, 1..20. Default 20.'),
});

export class GetAdminUserBansRequestDtoV1
  extends createZodDto(getAdminUserBansRequestSchemaV1)
  implements AdminUserBansParamsV1 {}
