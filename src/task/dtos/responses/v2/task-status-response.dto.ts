import { ResponseWrapper } from '@shared/response/response.wrapper';
import { JsonSerialized } from '@shared/types/json-serialized';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { taskSchemaV2 } from 'src/task/dtos/generic/v2/task.dto';
import { TaskWithRejectionReasonV2 } from 'src/task/interfaces/task';

const taskStatusResponseSchemaV2 = z.object({
  data: taskSchemaV2.extend({ rejectionReason: z.string().nullable() }),
});

export class TaskStatusResponseDtoV2
  extends createZodDto(taskStatusResponseSchemaV2)
  implements JsonSerialized<ResponseWrapper<TaskWithRejectionReasonV2>> {}
