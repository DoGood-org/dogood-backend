import { TaskStatus } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { checkRejectionReason } from 'src/task/dtos/shared/rejection-reason.schema';
import { UpdateTaskStatusRequestV1 } from 'src/task/interfaces/task';

// NOTE: REJECTED without a reason is refused by the service (400 TASK_REJECTION_REASON_REQUIRED, v1 envelope), not here.
export const updateTaskStatusRequestSchemaV1 = z
  .object({
    status: z.enum(TaskStatus),
    rejectionReason: z
      .string()
      .trim()
      .nullish()
      .describe(
        'Rejection reason, up to 500 characters, trimmed, no HTML tags; sent to the organizers in the notification. ' +
          'Required (non-blank) for `REJECTED`; ignored for any other status, which clears an earlier reason.',
      ),
  })
  .superRefine(checkRejectionReason);

export class UpdateTaskStatusRequestDtoV1
  extends createZodDto(updateTaskStatusRequestSchemaV1)
  implements UpdateTaskStatusRequestV1 {}
