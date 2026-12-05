import { UserReportStatus } from '@prisma/client';
import { GetAdminUserReportsRequestDtoV1 } from 'src/report/dtos/requests/v1/get-admin-user-reports-request.dto';
import { UpdateUserReportStatusRequestDtoV1 } from 'src/report/dtos/requests/v1/update-user-report-status-request.dto';

describe('GetAdminUserReportsRequestDtoV1', () => {
  const parse = (
    query: unknown,
  ): ReturnType<typeof GetAdminUserReportsRequestDtoV1.schema.safeParse> =>
    GetAdminUserReportsRequestDtoV1.schema.safeParse(query);

  it('should accept no paging at all and leave the defaults to the service', () => {
    const result = parse({});

    expect(result.success).toBe(true);
    expect(result.data).toEqual({});
  });

  it('should read page and limit from query strings as numbers', () => {
    expect(parse({ page: '3', limit: '15' }).data).toEqual({
      page: 3,
      limit: 15,
    });
  });

  it.each(['1', '20'])('should accept limit %p at the bounds', (limit) => {
    expect(parse({ limit }).success).toBe(true);
  });

  it.each([
    ['page 0', { page: '0' }, 'page'],
    ['a negative page', { page: '-1' }, 'page'],
    ['a fractional page', { page: '1.5' }, 'page'],
    ['a page that is not a number', { page: 'abc' }, 'page'],
    ['limit 0', { limit: '0' }, 'limit'],
    ['limit above 20', { limit: '21' }, 'limit'],
    ['a fractional limit', { limit: '2.5' }, 'limit'],
    ['a limit that is not a number', { limit: 'all' }, 'limit'],
  ])('should reject %s', (_label, query, field) => {
    const result = parse(query);

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([[field]]);
  });
});

describe('UpdateUserReportStatusRequestDtoV1', () => {
  const parse = (
    body: unknown,
  ): ReturnType<typeof UpdateUserReportStatusRequestDtoV1.schema.safeParse> =>
    UpdateUserReportStatusRequestDtoV1.schema.safeParse(body);

  it.each(Object.values(UserReportStatus))(
    'should accept status %s',
    (status: UserReportStatus) => {
      expect(parse({ status }).success).toBe(true);
    },
  );

  it('should offer exactly the three agreed statuses', () => {
    expect(Object.values(UserReportStatus).sort()).toEqual(
      ['PENDING', 'RESOLVED', 'REVIEWED'].sort(),
    );
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['empty', ''],
    ['unknown', 'CLOSED'],
    ['lower case', 'resolved'],
    ['a number', 1],
  ])('should reject a %s status', (_label, status: unknown) => {
    const result = parse({ status });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['status'],
    ]);
  });

  it('should drop everything but the status, so an admin cannot rewrite the report itself', () => {
    const result = parse({
      status: UserReportStatus.RESOLVED,
      reason: 'ADULT_CONTENT_PHOTO',
      authorUserId: 'someone',
      targetUserId: 'someone-else',
      deletedAt: '2026-12-05T00:00:00Z',
    });

    expect(result.data).toEqual({ status: UserReportStatus.RESOLVED });
  });
});
