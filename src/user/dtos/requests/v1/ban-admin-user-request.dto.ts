import { BlockType } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { HTML_TAG_PATTERN } from 'src/notification/interfaces/notification';
import {
  BanAdminUserDataV1,
  USER_BAN_REASON_MAX_LENGTH,
} from 'src/user/interfaces/user';

export const banAdminUserRequestSchemaV1 = z
  .object({
    banType: z
      .enum(BlockType)
      .describe(
        'Ban length: `THREE_DAYS`, `ONE_WEEK`, `ONE_MONTH` (30 days), `CUSTOM` (until `expiresAt`) or `PERMANENT`.',
      ),
    reason: z
      .string()
      .trim()
      .min(1)
      .max(USER_BAN_REASON_MAX_LENGTH)
      .refine((value) => !HTML_TAG_PATTERN.test(value), {
        message: 'HTML tags are not allowed',
      })
      // NOTE: Postgres cannot store a NUL character in text, the insert would be a 500.
      .refine((value) => !value.includes('\0'), {
        message: 'NUL characters are not allowed',
      })
      .describe(
        'Why the user is banned; trimmed, must not be blank, no HTML. The banned user sees it on login.',
      ),
    expiresAt: z.iso
      .datetime({ offset: true })
      .transform((value) => new Date(value))
      .nullish()
      .describe(
        'End of a `CUSTOM` ban: ISO datetime with offset, in the future. Required for `CUSTOM`, refused for the other types.',
      ),
  })
  .superRefine((body, ctx) => {
    const { banType, expiresAt } = body;

    if (banType !== BlockType.CUSTOM) {
      if (expiresAt) {
        ctx.addIssue({
          code: 'custom',
          path: ['expiresAt'],
          message: 'expiresAt is allowed only with the CUSTOM ban type',
        });
      }

      return;
    }

    if (!expiresAt) {
      ctx.addIssue({
        code: 'custom',
        path: ['expiresAt'],
        message: 'expiresAt is required for the CUSTOM ban type',
      });
    } else if (expiresAt <= new Date()) {
      ctx.addIssue({
        code: 'custom',
        path: ['expiresAt'],
        message: 'expiresAt must be in the future',
      });
    }
  });

export class BanAdminUserRequestDtoV1
  extends createZodDto(banAdminUserRequestSchemaV1)
  implements BanAdminUserDataV1 {}
