import { SiteRole, UserStatus } from '@prisma/client';
import { SuccessCode } from '@shared/constants/api-codes';
import { JsonSerialized } from '@shared/types/json-serialized';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { AdminUserResponseV1 } from 'src/user/interfaces/user';

const updateAdminUserResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.USER_ROLE_UPDATED),
  data: z.object({
    user: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      role: z.enum(SiteRole),
      status: z.enum(UserStatus),
      avatar: z.string().nullable(),
      createdAt: z.iso.datetime(),
    }),
  }),
});

export class UpdateAdminUserResponseDtoV1
  extends createZodDto(updateAdminUserResponseSchemaV1)
  implements JsonSerialized<AdminUserResponseV1> {}
