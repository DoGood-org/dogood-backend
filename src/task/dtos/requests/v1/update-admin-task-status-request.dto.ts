import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  ADMIN_TASK_LIMITS_V1,
  AdminTaskModerationStatusV1,
  UpdateAdminTaskStatusDataV1,
} from 'src/task/interfaces/task';

// NOTE: a blank description with `rejected` is refused by the service (400 TASK_REJECTION_REASON_REQUIRED, v1
// envelope) after the 404 check, not here, so a missing task answers 404 whatever the body says.
export const updateAdminTaskStatusRequestSchemaV1 = z.object({
  status: z
    .string()
    .transform((value) => value.toLowerCase())
    .pipe(z.enum(AdminTaskModerationStatusV1))
    .describe(
      '`confirmed` (the task becomes `CREATED`) or `rejected` (`REJECTED`); lower or upper case.',
    ),
  description: z
    .string()
    .trim()
    .max(ADMIN_TASK_LIMITS_V1.REJECTION_REASON_MAX_LENGTH)
    .nullish()
    .describe(
      'Rejection reason, up to 1000 characters, trimmed. Required (non-blank) for `rejected`; ' +
        'ignored for `confirmed`, which clears any earlier reason.',
    ),
});

export class UpdateAdminTaskStatusRequestDtoV1
  extends createZodDto(updateAdminTaskStatusRequestSchemaV1)
  implements UpdateAdminTaskStatusDataV1 {}
