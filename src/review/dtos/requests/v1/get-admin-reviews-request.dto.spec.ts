import { ReviewStatus } from '@prisma/client';
import { getAdminReviewsRequestSchemaV1 } from 'src/review/dtos/requests/v1/get-admin-reviews-request.dto';
import { AdminReviewTypeV1 } from 'src/review/interfaces/review';

describe('getAdminReviewsRequestSchemaV1', () => {
  const issuePaths = (query: object): PropertyKey[][] => {
    const result = getAdminReviewsRequestSchemaV1.safeParse(query);

    if (result.success) {
      return [];
    }

    return result.error.issues.map(({ path }) => path);
  };

  it('should accept an empty query', () => {
    expect(getAdminReviewsRequestSchemaV1.parse({})).toEqual({});
  });

  it.each(['approved', 'APPROVED'])('should upper-case status %s', (status) => {
    expect(getAdminReviewsRequestSchemaV1.parse({ status })).toEqual({
      status: ReviewStatus.APPROVED,
    });
  });

  it.each([
    { status: 'Approved' },
    { type: 'USER' },
    { type: 'task' },
    { target_id: 'not-a-uuid' },
  ])('should reject %o like the legacy enum', (query) => {
    expect(getAdminReviewsRequestSchemaV1.safeParse(query).success).toBe(false);
  });

  describe('rating', () => {
    it.each([
      ['1', 1],
      ['3', 3],
      ['5', 5],
    ])('should coerce the query string %s to %i', (rating, expected) => {
      expect(getAdminReviewsRequestSchemaV1.parse({ rating })).toEqual({
        rating: expected,
      });
    });

    it.each(['0', '6', '-1', '4.5', 'abc', '', ' '])(
      'should reject %p',
      (rating) => {
        expect(issuePaths({ rating })).toEqual([['rating']]);
      },
    );
  });

  describe('startFrom / finishTo', () => {
    it('should start a bare startFrom date at the beginning of that UTC day', () => {
      expect(
        getAdminReviewsRequestSchemaV1.parse({ startFrom: '2026-12-03' }),
      ).toEqual({ startFrom: new Date('2026-12-03T00:00:00.000Z') });
    });

    it('should stretch a bare finishTo date to the end of that UTC day', () => {
      expect(
        getAdminReviewsRequestSchemaV1.parse({ finishTo: '2026-12-03' }),
      ).toEqual({ finishTo: new Date('2026-12-03T23:59:59.999Z') });
    });

    it('should keep full datetimes as given, offset included', () => {
      expect(
        getAdminReviewsRequestSchemaV1.parse({
          startFrom: '2026-12-03T08:30:00Z',
          finishTo: '2026-12-03T12:00:00+02:00',
        }),
      ).toEqual({
        startFrom: new Date('2026-12-03T08:30:00.000Z'),
        finishTo: new Date('2026-12-03T10:00:00.000Z'),
      });
    });

    it('should find a single day when startFrom and finishTo are the same date', () => {
      const { startFrom, finishTo } = getAdminReviewsRequestSchemaV1.parse({
        startFrom: '2026-12-03',
        finishTo: '2026-12-03',
      });

      expect(startFrom).toEqual(new Date('2026-12-03T00:00:00.000Z'));
      expect(finishTo).toEqual(new Date('2026-12-03T23:59:59.999Z'));
    });

    it.each([
      '03.12.2026',
      '2026/12/03',
      '2026-13-01',
      '2026-02-30',
      '2026-12-03T10:00',
      'yesterday',
      '1733184000000',
      '',
    ])('should reject the non-ISO date %p in both fields', (value) => {
      expect(issuePaths({ startFrom: value })).toEqual([['startFrom']]);
      expect(issuePaths({ finishTo: value })).toEqual([['finishTo']]);
    });

    it('should reject finishTo earlier than startFrom', () => {
      const result = getAdminReviewsRequestSchemaV1.safeParse({
        startFrom: '2026-12-05',
        finishTo: '2026-12-04',
      });

      expect(result.success).toBe(false);
      expect(result.error?.issues).toEqual([
        expect.objectContaining({
          path: ['finishTo'],
          message: 'finishTo must not be earlier than startFrom',
        }),
      ]);
    });

    it('should reject a datetime finishTo one millisecond before startFrom', () => {
      expect(
        issuePaths({
          startFrom: '2026-12-04T10:00:00.000Z',
          finishTo: '2026-12-04T09:59:59.999Z',
        }),
      ).toEqual([['finishTo']]);
    });

    it('should accept startFrom equal to finishTo down to the millisecond', () => {
      expect(
        getAdminReviewsRequestSchemaV1.safeParse({
          startFrom: '2026-12-04T10:00:00Z',
          finishTo: '2026-12-04T10:00:00Z',
        }).success,
      ).toBe(true);
    });
  });

  describe('search', () => {
    it('should trim and lower-case the search', () => {
      expect(
        getAdminReviewsRequestSchemaV1.parse({ search: '  John DOE  ' }),
      ).toEqual({ search: 'john doe' });
    });

    it('should lower-case non-latin letters too', () => {
      expect(getAdminReviewsRequestSchemaV1.parse({ search: 'ОЛЕНА' })).toEqual(
        { search: 'олена' },
      );
    });

    it.each(['', '   '])('should reject the blank search %p', (search) => {
      expect(issuePaths({ search })).toEqual([['search']]);
    });
  });

  describe('page and limit', () => {
    it('should coerce the query strings', () => {
      expect(
        getAdminReviewsRequestSchemaV1.parse({ page: '2', limit: '20' }),
      ).toEqual({ page: 2, limit: 20 });
    });

    it.each(['0', '-1', '1.5', 'abc', ''])(
      'should reject the page %p',
      (page) => {
        expect(issuePaths({ page })).toEqual([['page']]);
      },
    );

    it.each(['0', '21', '1.5', 'abc', ''])(
      'should reject the limit %p',
      (limit) => {
        expect(issuePaths({ limit })).toEqual([['limit']]);
      },
    );
  });

  it('should parse every filter together', () => {
    expect(
      getAdminReviewsRequestSchemaV1.parse({
        type: 'user',
        status: 'pending',
        target_id: '11111111-1111-4111-8111-111111111111',
        rating: '4',
        startFrom: '2026-12-01',
        finishTo: '2026-12-31',
        search: 'Great',
      }),
    ).toEqual({
      type: AdminReviewTypeV1.USER,
      status: ReviewStatus.PENDING,
      target_id: '11111111-1111-4111-8111-111111111111',
      rating: 4,
      startFrom: new Date('2026-12-01T00:00:00.000Z'),
      finishTo: new Date('2026-12-31T23:59:59.999Z'),
      search: 'great',
    });
  });
});
