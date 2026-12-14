import { CategoryType, TaskStatus } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  ADMIN_TASK_LIMITS_V1,
  AdminTasksParamsV1,
} from 'src/task/interfaces/task';

// NOTE: enum filters are case-insensitive like the `status` filters of `admin/users` and `reviews/admin/all`.
const caseInsensitiveEnum = <Value extends string>(
  values: Record<string, Value>,
): z.ZodPipe<
  z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>,
  z.ZodEnum<Record<string, Value>>
> =>
  z
    .string()
    .transform((value) => value.toUpperCase())
    .pipe(z.enum(values));

export const getAdminTasksRequestSchemaV1 = z.object({
  search: z
    .string()
    .trim()
    .min(1)
    .max(ADMIN_TASK_LIMITS_V1.SEARCH_MAX_LENGTH)
    .optional()
    .describe(
      'Case-insensitive substring of the title, the location (place name, city, region or country) ' +
        'or the organizer (user or organization name); trimmed, 1..100 characters.',
    ),
  category: caseInsensitiveEnum(CategoryType)
    .optional()
    .describe('A category the task has; lower or upper case.'),
  status: caseInsensitiveEnum(TaskStatus)
    .optional()
    .describe(
      'Task status, exact; lower or upper case. `PENDING` — waiting for moderation, ' +
        '`CREATED` — confirmed, `REJECTED` — rejected.',
    ),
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
    .max(ADMIN_TASK_LIMITS_V1.PAGE_SIZE_MAX)
    .optional()
    .describe('Tasks per page, 1..20. Default 20.'),
});

export class GetAdminTasksRequestDtoV1
  extends createZodDto(getAdminTasksRequestSchemaV1)
  implements AdminTasksParamsV1 {}
