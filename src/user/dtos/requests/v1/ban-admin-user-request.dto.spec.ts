import { BlockType } from '@prisma/client';
import { banAdminUserRequestSchemaV1 } from 'src/user/dtos/requests/v1/ban-admin-user-request.dto';
import { USER_BAN_REASON_MAX_LENGTH } from 'src/user/interfaces/user';

describe('banAdminUserRequestSchemaV1', () => {
  const now = new Date('2027-01-01T12:00:00.000Z');
  const futureDate = '2027-02-01T10:00:00+02:00';

  const getErrorPaths = (body: unknown): PropertyKey[][] =>
    banAdminUserRequestSchemaV1
      .safeParse(body)
      .error?.issues.map(({ path }) => path) ?? [];

  beforeAll(() => {
    jest.useFakeTimers({ now });
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it.each([
    BlockType.THREE_DAYS,
    BlockType.ONE_WEEK,
    BlockType.ONE_MONTH,
    BlockType.PERMANENT,
  ])('should accept %s without expiresAt and trim the reason', (banType) => {
    expect(
      banAdminUserRequestSchemaV1.parse({ banType, reason: '  Spam ' }),
    ).toEqual({ banType, reason: 'Spam' });
  });

  it('should accept CUSTOM with a future expiresAt as a Date', () => {
    expect(
      banAdminUserRequestSchemaV1.parse({
        banType: BlockType.CUSTOM,
        reason: 'Spam',
        expiresAt: futureDate,
      }),
    ).toEqual({
      banType: BlockType.CUSTOM,
      reason: 'Spam',
      expiresAt: new Date('2027-02-01T08:00:00.000Z'),
    });
  });

  it('should accept expiresAt null for a type other than CUSTOM', () => {
    expect(
      getErrorPaths({
        banType: BlockType.PERMANENT,
        reason: 'Spam',
        expiresAt: null,
      }),
    ).toEqual([]);
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['in the past', '2026-12-31T12:00:00Z'],
    ['exactly now', now.toISOString()],
    ['a bare date', '2027-02-01'],
    ['without an offset', '2027-02-01T10:00:00'],
    ['a number', 1800000000000],
  ])('should refuse CUSTOM with expiresAt %s', (_label, expiresAt: unknown) => {
    expect(
      getErrorPaths({ banType: BlockType.CUSTOM, reason: 'Spam', expiresAt }),
    ).toEqual([['expiresAt']]);
  });

  it.each([BlockType.THREE_DAYS, BlockType.PERMANENT])(
    'should refuse expiresAt with %s',
    (banType) => {
      expect(
        getErrorPaths({ banType, reason: 'Spam', expiresAt: futureDate }),
      ).toEqual([['expiresAt']]);
    },
  );

  it.each([
    ['missing', undefined],
    ['null', null],
    ['empty', ''],
    ['blank', '   '],
    ['too long', 'a'.repeat(USER_BAN_REASON_MAX_LENGTH + 1)],
    ['with HTML', 'Spam <script>alert(1)</script>'],
    ['with a NUL character', 'Spam\0'],
    ['a list', ['Spam']],
  ])('should refuse a reason that is %s', (_label, reason: unknown) => {
    expect(getErrorPaths({ banType: BlockType.PERMANENT, reason })).toEqual([
      ['reason'],
    ]);
  });

  it('should accept a reason of exactly the maximum length', () => {
    expect(
      getErrorPaths({
        banType: BlockType.PERMANENT,
        reason: 'a'.repeat(USER_BAN_REASON_MAX_LENGTH),
      }),
    ).toEqual([]);
  });

  it.each([undefined, null, 'FOREVER', 'permanent'])(
    'should refuse banType %p',
    (banType) => {
      expect(getErrorPaths({ banType, reason: 'Spam' })).toEqual([['banType']]);
    },
  );

  it('should strip the fields the client must not set', () => {
    expect(
      banAdminUserRequestSchemaV1.parse({
        banType: BlockType.PERMANENT,
        reason: 'Spam',
        bannedById: 'someone',
        userId: 'someone',
        status: 'ACTIVE',
      }),
    ).toEqual({ banType: BlockType.PERMANENT, reason: 'Spam' });
  });
});
