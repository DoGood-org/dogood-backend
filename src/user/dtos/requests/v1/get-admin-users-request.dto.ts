import { Prisma, SiteRole, UserStatus } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  AdminUserSortFieldV1,
  AdminUsersParamsV1,
} from 'src/user/interfaces/user';

const END_OF_DAY_MS = 24 * 60 * 60 * 1000 - 1;

const isoDateOrDateTimeSchema = z.union([
  z.iso.datetime({ offset: true }),
  z.iso.date(),
]);

// NOTE: a bare date (`2026-12-03`) in `registeredTo` covers the whole UTC day, so `from=to=<day>` finds that day.
export const getAdminUsersRequestSchemaV1 = z.object({
  name: z.string().trim().min(1).optional(),
  email: z.string().trim().min(1).optional(),
  role: z.enum(SiteRole).optional(),
  // NOTE: case-insensitive like the `status` filter of `reviews/admin/all`.
  status: z
    .enum(['active', 'banned', UserStatus.ACTIVE, UserStatus.BANNED])
    .transform((status) => status.toUpperCase())
    .pipe(z.enum(UserStatus))
    .optional(),
  registeredFrom: isoDateOrDateTimeSchema
    .transform((value) => new Date(value))
    .optional(),
  registeredTo: isoDateOrDateTimeSchema
    .transform((value) => {
      const date = new Date(value);

      if (z.iso.date().safeParse(value).success) {
        return new Date(date.getTime() + END_OF_DAY_MS);
      }

      return date;
    })
    .optional(),
  sort: z.enum(AdminUserSortFieldV1).optional(),
  sortDirection: z
    .enum([Prisma.SortOrder.asc, Prisma.SortOrder.desc])
    .optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(20).optional(),
});

export class GetAdminUsersRequestDtoV1
  extends createZodDto(getAdminUsersRequestSchemaV1)
  implements AdminUsersParamsV1 {}
