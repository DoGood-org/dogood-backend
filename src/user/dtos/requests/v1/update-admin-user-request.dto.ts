import { SiteRole } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { UpdateAdminUserDataV1 } from 'src/user/interfaces/user';

export const updateAdminUserRequestSchemaV1 = z.object({
  role: z.enum(SiteRole).describe('New site role, exact.'),
});

export class UpdateAdminUserRequestDtoV1
  extends createZodDto(updateAdminUserRequestSchemaV1)
  implements UpdateAdminUserDataV1 {}
