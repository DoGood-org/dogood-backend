import { SuccessCode } from '@shared/constants/api-codes';
import { JsonSerialized } from '@shared/types/json-serialized';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { taskSchemaV1 } from 'src/task/dtos/generic/v1/task.dto';
import { TaskStatusResponseV1 } from 'src/task/interfaces/task';

const taskStatusResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.TASK_STATUS_UPDATED),
  data: z.object({
    task: taskSchemaV1.extend({ rejectionReason: z.string().nullable() }),
  }),
});

export class TaskStatusResponseDtoV1
  extends createZodDto(taskStatusResponseSchemaV1)
  implements JsonSerialized<TaskStatusResponseV1> {}
