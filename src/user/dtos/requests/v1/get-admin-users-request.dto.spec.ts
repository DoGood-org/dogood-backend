import { UserStatus } from '@prisma/client';
import { getAdminUsersRequestSchemaV1 } from 'src/user/dtos/requests/v1/get-admin-users-request.dto';

describe('getAdminUsersRequestSchemaV1', () => {
  it('should accept an empty query', () => {
    expect(getAdminUsersRequestSchemaV1.parse({})).toEqual({});
  });

  it('should coerce page and limit from query strings', () => {
    expect(
      getAdminUsersRequestSchemaV1.parse({ page: '2', limit: '10' }),
    ).toEqual({ page: 2, limit: 10 });
  });

  it('should reject a page below 1', () => {
    expect(getAdminUsersRequestSchemaV1.safeParse({ page: '0' }).success).toBe(
      false,
    );
  });

  it('should reject a limit above 20', () => {
    expect(
      getAdminUsersRequestSchemaV1.safeParse({ limit: '21' }).success,
    ).toBe(false);
  });

  it('should reject an unknown role and sort field', () => {
    expect(
      getAdminUsersRequestSchemaV1.safeParse({ role: 'OWNER' }).success,
    ).toBe(false);
    expect(
      getAdminUsersRequestSchemaV1.safeParse({ sort: 'password' }).success,
    ).toBe(false);
  });

  it('should reject a registration date that is not ISO', () => {
    expect(
      getAdminUsersRequestSchemaV1.safeParse({ registeredFrom: '03.12.2026' })
        .success,
    ).toBe(false);
  });

  it('should stretch a bare registeredTo date to the end of that UTC day', () => {
    const { registeredFrom, registeredTo } = getAdminUsersRequestSchemaV1.parse(
      { registeredFrom: '2026-12-03', registeredTo: '2026-12-03' },
    );

    expect(registeredFrom).toEqual(new Date('2026-12-03T00:00:00.000Z'));
    expect(registeredTo).toEqual(new Date('2026-12-03T23:59:59.999Z'));
  });

  it('should keep a full registeredTo datetime as is', () => {
    const { registeredTo } = getAdminUsersRequestSchemaV1.parse({
      registeredTo: '2026-12-03T12:00:00+02:00',
    });

    expect(registeredTo).toEqual(new Date('2026-12-03T10:00:00.000Z'));
  });

  it('should trim name and email and reject blank ones', () => {
    expect(
      getAdminUsersRequestSchemaV1.parse({ name: ' ann ', email: ' @mail ' }),
    ).toEqual({ name: 'ann', email: '@mail' });
    expect(getAdminUsersRequestSchemaV1.safeParse({ name: '  ' }).success).toBe(
      false,
    );
  });

  it.each([
    ['active', UserStatus.ACTIVE],
    ['banned', UserStatus.BANNED],
    [UserStatus.ACTIVE, UserStatus.ACTIVE],
    [UserStatus.BANNED, UserStatus.BANNED],
  ])('should accept status %s as %s', (status, expected) => {
    expect(getAdminUsersRequestSchemaV1.parse({ status })).toEqual({
      status: expected,
    });
  });

  it.each(['Active', 'DELETED', '', 'banned '])(
    'should reject status %p',
    (status) => {
      const result = getAdminUsersRequestSchemaV1.safeParse({ status });

      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(['status']);
    },
  );
});
