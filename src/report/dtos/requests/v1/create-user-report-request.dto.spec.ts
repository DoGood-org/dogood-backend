import { UserReportReason } from '@prisma/client';
import { CreateUserReportRequestDtoV1 } from 'src/report/dtos/requests/v1/create-user-report-request.dto';

describe('CreateUserReportRequestDtoV1', () => {
  const targetUserId = '7d3f1e7a-2b7c-4c1e-9f8a-1a2b3c4d5e6f';
  const validBody = {
    targetUserId,
    reason: UserReportReason.ADULT_CONTENT_PHOTO,
  };

  const parse = (
    body: unknown,
  ): ReturnType<typeof CreateUserReportRequestDtoV1.schema.safeParse> =>
    CreateUserReportRequestDtoV1.schema.safeParse(body);

  describe('reason', () => {
    it('should offer exactly the agreed reasons', () => {
      expect(Object.values(UserReportReason).sort()).toEqual(
        [
          'ADULT_CONTENT_PHOTO',
          'INAPPROPRIATE_NICKNAME',
          'PROFANE_DESCRIPTION',
          'FAKE_IDENTITY',
          'UNDERAGE_OR_COMPROMISED_ACCOUNT',
          'FRAUD_SCAM_OR_PHISHING',
          'SPAM',
          'HARASSMENT_OR_THREATS',
          'HATE_SPEECH_OR_DISCRIMINATION',
          'INAPPROPRIATE_CONTENT',
          'ILLEGAL_ACTIVITY',
          'PRIVACY_OR_IP_VIOLATION',
          'OTHER',
        ].sort(),
      );
    });

    it.each(Object.values(UserReportReason))(
      'should accept reason %s',
      (reason: UserReportReason) => {
        expect(parse({ ...validBody, reason }).success).toBe(true);
      },
    );

    it.each([
      ['missing', undefined],
      ['null', null],
      ['empty', ''],
      ['unknown', 'BORING_PROFILE'],
      ['lower case', 'adult_content_photo'],
      ['a human label', 'Spam or unwanted promotion'],
      ['a number', 0],
      ['an array of reasons', [UserReportReason.ADULT_CONTENT_PHOTO]],
    ])('should reject a %s reason', (_label, reason: unknown) => {
      const result = parse({ ...validBody, reason });

      expect(result.success).toBe(false);
      expect(result.error?.issues.map((issue) => issue.path)).toEqual([
        ['reason'],
      ]);
    });
  });

  describe('targetUserId', () => {
    it.each([
      ['missing', undefined],
      ['null', null],
      ['empty', ''],
      ['not a uuid', 'abc'],
      ['a uuid with spaces around', ` ${targetUserId} `],
      ['a uuid without dashes', targetUserId.replaceAll('-', '')],
      ['a number', 42],
      ['an object', { id: targetUserId }],
    ])('should reject a %s target', (_label, value: unknown) => {
      const result = parse({ ...validBody, targetUserId: value });

      expect(result.success).toBe(false);
      expect(result.error?.issues.map((issue) => issue.path)).toEqual([
        ['targetUserId'],
      ]);
    });
  });

  it('should reject a body that is not an object', () => {
    expect(parse(null).success).toBe(false);
    expect(parse('ADULT_CONTENT_PHOTO').success).toBe(false);
  });

  it('should drop fields the client must not set: author, status, id', () => {
    const result = parse({
      ...validBody,
      authorUserId: 'someone-else-id',
      status: 'RESOLVED',
      id: 'chosen-id',
      deletedAt: '2026-12-05T00:00:00Z',
    });

    expect(result.success).toBe(true);
    expect(result.data).toEqual(validBody);
  });
});
