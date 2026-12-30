import { TaskStatus } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { checkRejectionReason } from 'src/task/dtos/shared/rejection-reason.schema';
import { UpdateTaskStatusRequestV2 } from 'src/task/interfaces/task';

export const updateTaskStatusRequestSchemaV2 = z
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
  .superRefine((body, ctx) => {
    const { status, rejectionReason } = body;

    if (status === TaskStatus.REJECTED && !rejectionReason) {
      ctx.addIssue({
        code: 'custom',
        path: ['rejectionReason'],
        message: 'Rejection reason is required when status is REJECTED',
      });
    }

    checkRejectionReason(body, ctx);
  });

export class UpdateTaskStatusRequestDtoV2
  extends createZodDto(updateTaskStatusRequestSchemaV2)
  implements UpdateTaskStatusRequestV2 {}
