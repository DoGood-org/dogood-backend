import { BlockType } from '@prisma/client';
import { ErrorCode } from '@shared/constants/api-codes';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

// NOTE: Swagger-only shapes of error bodies; nothing parses them. v1 business errors use the `V1ApiException`
// envelope, while the global `ZodValidationPipe` answers 400 in the plain Nest shape on every version (TD-20).

const v1ErrorResponseSchema = z.object({
  status: z.literal('error'),
  statusCode: z.number().int(),
  code: z.enum(ErrorCode).nullable(),
  message: z.string(),
});

// NOTE: `V1ApiException.suspended` — the legacy `authenticateUser` body for a banned user.
const v1SuspendedResponseSchema = z.object({
  message: z.literal('Your account has been suspended'),
  code: z.literal(ErrorCode.USER_WAS_BANNED),
  bannedUser: z.object({
    accountId: z.string(),
    suspendedOn: z.iso.datetime(),
    suspensionType: z.enum(BlockType).nullable(),
    reason: z.string(),
    banExpiresAt: z.iso.datetime().nullable(),
  }),
});

const validationErrorResponseSchema = z.object({
  statusCode: z.literal(400),
  message: z.literal('Validation failed'),
  errors: z.array(
    z.looseObject({
      code: z.string(),
      path: z.array(z.union([z.string(), z.number()])),
      message: z.string(),
    }),
  ),
});

export class V1ErrorResponseDto extends createZodDto(v1ErrorResponseSchema) {}

export class V1SuspendedResponseDto extends createZodDto(
  v1SuspendedResponseSchema,
) {}

export class ValidationErrorResponseDto extends createZodDto(
  validationErrorResponseSchema,
) {}
