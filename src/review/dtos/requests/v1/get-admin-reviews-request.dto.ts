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
// `rating`, `startFrom`, `finishTo` and `search` are not in legacy; added for the admin panel.
// A bare date in `finishTo` covers the whole UTC day, so `startFrom=finishTo=<day>` finds that day.
export const getAdminReviewsRequestSchemaV1 = z
  .object({
    type: z.enum(AdminReviewTypeV1).optional(),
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
      .optional(),
    target_id: z.uuid({ message: 'Invalid Target ID format' }).optional(),
    rating: z.coerce.number().int().min(1).max(5).optional(),
    startFrom: isoDateOrDateTimeSchema
      .transform((value) => new Date(value))
      .optional(),
    finishTo: isoDateOrDateTimeSchema
      .transform((value) => {
        const date = new Date(value);

        if (z.iso.date().safeParse(value).success) {
          return new Date(date.getTime() + END_OF_DAY_MS);
        }

        return date;
      })
      .optional(),
    search: z.string().trim().min(1).toLowerCase().optional(),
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
