import { SiteRole, UserStatus } from '@prisma/client';
import { SuccessCode } from '@shared/constants/api-codes';
import { JsonSerialized } from '@shared/types/json-serialized';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { AdminUsersResponseV1 } from 'src/user/interfaces/user';

const getAdminUsersResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.USER_DATA_RETRIEVED),
  data: z.object({
    users: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        email: z.string(),
        role: z.enum(SiteRole),
        status: z.enum(UserStatus),
        avatar: z.string().nullable(),
        createdAt: z.iso.datetime(),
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

export class GetAdminUsersResponseDtoV1
  extends createZodDto(getAdminUsersResponseSchemaV1)
  implements JsonSerialized<AdminUsersResponseV1> {}
