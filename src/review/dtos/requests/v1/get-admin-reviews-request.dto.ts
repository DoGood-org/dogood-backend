import { ReviewStatus } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  AdminReviewsParamsV1,
  AdminReviewTypeV1,
} from 'src/review/interfaces/review';

const END_OF_DAY_MS = 24 * 60 * 60 * 1000 - 1;

const isoDateOrDateTimeSchema = z.union([
  z.iso.datetime({ offset: true }),
  z.iso.date(),
]);

// NOTE: legacy nested these under a `query` key that `req.query` never has, so the route always
// answered 400; the flat shape is the intended contract (task Decision 1).
// `rating`, `startFrom`, `finishTo`, `search`, `page` and `limit` are not in legacy; added for the admin panel.
// A bare date in `finishTo` covers the whole UTC day, so `startFrom=finishTo=<day>` finds that day.
export const getAdminReviewsRequestSchemaV1 = z
  .object({
    type: z
      .enum(AdminReviewTypeV1)
      .optional()
      .describe(
        'Which table to read. Omitted — all four (user, organization, task and platform reviews), ' +
          'newest first; task reviews come only this way.',
      ),
    status: z
      .enum([
        'pending',
        'approved',
        'rejected',
        ReviewStatus.PENDING,
        ReviewStatus.APPROVED,
        ReviewStatus.REJECTED,
      ])
      .transform((status) => status.toUpperCase())
      .pipe(z.enum(ReviewStatus))
      .optional()
      .describe('Moderation status, exact; lower or upper case.'),
    target_id: z
      .uuid({ message: 'Invalid Target ID format' })
      .optional()
      .describe(
        'Reviewed user id with `type=user`, reviewed organization id with `type=organization`; ' +
          'ignored otherwise.',
      ),
    rating: z.coerce
      .number()
      .int()
      .min(1)
      .max(5)
      .optional()
      .describe('Rating, exact, 1..5.'),
    startFrom: isoDateOrDateTimeSchema
      .transform((value) => new Date(value))
      .optional()
      .describe(
        'Created at or after: ISO date (`2026-12-01`, start of the UTC day) or datetime with offset.',
      ),
    finishTo: isoDateOrDateTimeSchema
      .transform((value) => {
        const date = new Date(value);

        if (z.iso.date().safeParse(value).success) {
          return new Date(date.getTime() + END_OF_DAY_MS);
        }

        return date;
      })
      .optional()
      .describe(
        'Created at or before: ISO date (`2026-12-31`, covers the whole UTC day) or datetime with offset. ' +
          'Earlier than `startFrom` is 400.',
      ),
    search: z
      .string()
      .trim()
      .min(1)
      .toLowerCase()
      .optional()
      .describe(
        'Case-insensitive substring of the comment, the author user name or the author organization name; ' +
          'trimmed, must not be blank.',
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
      .max(20)
      .optional()
      .describe('Reviews per page, 1..20. Default 20.'),
  })
  .superRefine((query, ctx) => {
    const { startFrom, finishTo } = query;

    if (startFrom && finishTo && startFrom > finishTo) {
      ctx.addIssue({
        code: 'custom',
        path: ['finishTo'],
        message: 'finishTo must not be earlier than startFrom',
      });
    }
  });

export class GetAdminReviewsRequestDtoV1
  extends createZodDto(getAdminReviewsRequestSchemaV1)
  implements AdminReviewsParamsV1 {}
