import { TaskStatus } from '@prisma/client';
import { z } from 'zod';
import { HTML_TAG_PATTERN } from 'src/notification/interfaces/notification';
import { TASK_REJECTION_REASON_MAX_LENGTH } from 'src/task/interfaces/task';

export const rejectionReasonSchema = z
  .string()
  .trim()
  .max(TASK_REJECTION_REASON_MAX_LENGTH)
  .refine((value) => !HTML_TAG_PATTERN.test(value), {
    message: 'HTML tags are not allowed',
  });

// NOTE: the reason is used only with REJECTED, so its limits must not refuse any other status.
export const checkRejectionReason = (
  body: { status: TaskStatus; rejectionReason?: string | null },
  ctx: z.RefinementCtx,
): void => {
  const { status, rejectionReason } = body;

  if (status !== TaskStatus.REJECTED || !rejectionReason) {
    return;
  }

  const { error } = rejectionReasonSchema.safeParse(rejectionReason);

  for (const { message } of error?.issues ?? []) {
    ctx.addIssue({ code: 'custom', path: ['rejectionReason'], message });
  }
};
