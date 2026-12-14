import { CategoryType, HostType, TaskStatus } from '@prisma/client';
import { SuccessCode } from '@shared/constants/api-codes';
import { JsonSerialized } from '@shared/types/json-serialized';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  AdminTaskDeletedResponseV1,
  AdminTaskResponseV1,
  AdminTasksResponseV1,
} from 'src/task/interfaces/task';

const adminTaskOrganizerSchemaV1 = z
  .object({
    type: z
      .enum(HostType)
      .describe('Who hosts the task: a user or an organization.'),
    id: z.string().describe('User id or organization id, by `type`.'),
    name: z.string(),
    avatar: z.string().nullable(),
  })
  .nullable()
  .describe(
    'The organizer; null only if the host lost its user / organization.',
  );

const adminTaskLocationSchemaV1 = z.object({
  name: z.string().nullable().describe('Place name given by the organizer.'),
  country: z.string().nullable(),
  region: z.string().nullable(),
  city: z.string().nullable(),
});

const adminTasksResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.TASKS_RETRIEVED),
  data: z.object({
    tasks: z.array(
      z.object({
        id: z.string(),
        image: z
          .string()
          .nullable()
          .describe('Task picture URL; null when there is none.'),
        title: z.string(),
        location: adminTaskLocationSchemaV1
          .nullable()
          .describe('null when the task has no location.'),
        organizedBy: adminTaskOrganizerSchemaV1,
        status: z.enum(TaskStatus),
        categories: z.array(z.enum(CategoryType)),
      }),
    ),
  }),
  pagination: z.object({
    total: z.number().int(),
    page: z.number().int(),
    limit: z.number().int(),
    totalPages: z.number().int(),
    hasNextPage: z.boolean(),
    hasPreviousPage: z.boolean(),
  }),
});

const adminTaskSchemaV1 = z.object({
  id: z.string(),
  image: z
    .string()
    .nullable()
    .describe('Task picture URL; null when there is none.'),
  title: z.string(),
  description: z.string(),
  status: z.enum(TaskStatus),
  rejectionReason: z
    .string()
    .nullable()
    .describe('Set only while the task is REJECTED.'),
  categories: z.array(z.enum(CategoryType)),
  startDate: z.iso.datetime().describe('Start date and time (UTC).'),
  endDate: z.iso.datetime().nullable().describe('End date and time (UTC).'),
  location: adminTaskLocationSchemaV1
    .extend({
      latitude: z.number().nullable(),
      longitude: z.number().nullable(),
    })
    .nullable()
    .describe('null when the task has no location.'),
  organizedBy: adminTaskOrganizerSchemaV1,
  donateGoal: z
    .object({
      collected: z
        .number()
        .describe('Collected so far (`currentAmount`, 0 when unset).'),
      goal: z.number().describe('Amount needed (`amount`).'),
      remaining: z.number().describe('goal - collected, never below 0.'),
      currency: z.string().nullable(),
    })
    .nullable()
    .describe('null when the task has no donation goal.'),
  requirements: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

const getAdminTaskResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.TASK_RETRIEVED),
  data: adminTaskSchemaV1,
});

const updateAdminTaskStatusResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.TASK_STATUS_UPDATED),
  data: adminTaskSchemaV1,
});

const deleteAdminTaskResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.TASK_DELETED),
  data: z.object({ id: z.string().describe('Id of the deleted task.') }),
});

export class AdminTasksResponseDtoV1
  extends createZodDto(adminTasksResponseSchemaV1)
  implements JsonSerialized<AdminTasksResponseV1> {}

export class GetAdminTaskResponseDtoV1
  extends createZodDto(getAdminTaskResponseSchemaV1)
  implements JsonSerialized<AdminTaskResponseV1> {}

export class UpdateAdminTaskStatusResponseDtoV1
  extends createZodDto(updateAdminTaskStatusResponseSchemaV1)
  implements JsonSerialized<AdminTaskResponseV1> {}

export class DeleteAdminTaskResponseDtoV1
  extends createZodDto(deleteAdminTaskResponseSchemaV1)
  implements JsonSerialized<AdminTaskDeletedResponseV1> {}
