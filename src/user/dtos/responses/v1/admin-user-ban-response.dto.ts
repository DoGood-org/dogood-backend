import { BlockType, SiteRole, UserStatus } from '@prisma/client';
import { SuccessCode } from '@shared/constants/api-codes';
import { JsonSerialized } from '@shared/types/json-serialized';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  AdminUserBannedResponseV1,
  AdminUserBansResponseV1,
  AdminUserResponseV1,
} from 'src/user/interfaces/user';

const adminUserSchemaV1 = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(SiteRole),
  status: z.enum(UserStatus),
  avatar: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

const banActorSchemaV1 = z.object({ id: z.string(), name: z.string() });

const adminUserBanSchemaV1 = z.object({
  id: z.string(),
  banType: z.enum(BlockType),
  banReason: z.string(),
  banExpiresAt: z.iso
    .datetime()
    .nullable()
    .describe('End of the ban; null for a permanent one.'),
  bannedAt: z.iso.datetime(),
  bannedBy: banActorSchemaV1
    .nullable()
    .describe('Who banned; null when that account no longer exists.'),
  unbannedAt: z.iso
    .datetime()
    .nullable()
    .describe(
      'When the ban was lifted by hand; null while it is in force or when it ran out by itself.',
    ),
  unbannedBy: banActorSchemaV1.nullable(),
});

const banAdminUserResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.USER_BANNED),
  data: z.object({ user: adminUserSchemaV1, ban: adminUserBanSchemaV1 }),
});

const unbanAdminUserResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.USER_UNBANNED),
  data: z.object({ user: adminUserSchemaV1 }),
});

const getAdminUserBansResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.USER_BANS_RETRIEVED),
  data: z.object({ bans: z.array(adminUserBanSchemaV1) }),
  pagination: z.object({
    total: z.number().int(),
    page: z.number().int(),
    limit: z.number().int(),
    totalPages: z.number().int(),
    hasNextPage: z.boolean(),
    hasPreviousPage: z.boolean(),
  }),
});

export class BanAdminUserResponseDtoV1
  extends createZodDto(banAdminUserResponseSchemaV1)
  implements JsonSerialized<AdminUserBannedResponseV1> {}

export class UnbanAdminUserResponseDtoV1
  extends createZodDto(unbanAdminUserResponseSchemaV1)
  implements JsonSerialized<AdminUserResponseV1> {}

export class GetAdminUserBansResponseDtoV1
  extends createZodDto(getAdminUserBansResponseSchemaV1)
  implements JsonSerialized<AdminUserBansResponseV1> {}
