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
  name: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe(
      'Case-insensitive substring of the name; trimmed, must not be blank.',
    ),
  email: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe(
      'Case-insensitive substring of the email; trimmed, must not be blank.',
    ),
  role: z.enum(SiteRole).optional().describe('Site role, exact.'),
  // NOTE: case-insensitive like the `status` filter of `reviews/admin/all`.
  status: z
    .enum(['active', 'banned', UserStatus.ACTIVE, UserStatus.BANNED])
    .transform((status) => status.toUpperCase())
    .pipe(z.enum(UserStatus))
    .optional()
    .describe('Account status, exact; lower or upper case.'),
  registeredFrom: isoDateOrDateTimeSchema
    .transform((value) => new Date(value))
    .optional()
    .describe(
      'Registered at or after: ISO date (`2026-12-01`, start of the UTC day) or datetime with offset.',
    ),
  registeredTo: isoDateOrDateTimeSchema
    .transform((value) => {
      const date = new Date(value);

      if (z.iso.date().safeParse(value).success) {
        return new Date(date.getTime() + END_OF_DAY_MS);
      }

      return date;
    })
    .optional()
    .describe(
      'Registered at or before: ISO date (`2026-12-31`, covers the whole UTC day) or datetime with offset.',
    ),
  sort: z
    .enum(AdminUserSortFieldV1)
    .optional()
    .describe('Sort field. Default `createdAt`; ties are ordered by id.'),
  sortDirection: z
    .enum([Prisma.SortOrder.asc, Prisma.SortOrder.desc])
    .optional()
    .describe('Sort direction. Default `desc`.'),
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
    .describe('Users per page, 1..20. Default 20.'),
});

export class GetAdminUsersRequestDtoV1
  extends createZodDto(getAdminUsersRequestSchemaV1)
  implements AdminUsersParamsV1 {}
