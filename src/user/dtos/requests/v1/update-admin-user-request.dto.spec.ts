import { SiteRole } from '@prisma/client';
import { updateAdminUserRequestSchemaV1 } from 'src/user/dtos/requests/v1/update-admin-user-request.dto';

describe('updateAdminUserRequestSchemaV1', () => {
  it.each(['ADMIN', 'MODERATOR', 'SUPPORT', 'USER'])(
    'should accept the role %s',
    (role) => {
      expect(updateAdminUserRequestSchemaV1.parse({ role })).toEqual({ role });
    },
  );

  it.each([{}, { role: null }, { role: 'admin' }, { role: 'MEMBER' }])(
    'should refuse %j',
    (body) => {
      expect(updateAdminUserRequestSchemaV1.safeParse(body).success).toBe(
        false,
      );
    },
  );

  it('should strip every field except the role', () => {
    expect(
      updateAdminUserRequestSchemaV1.parse({
        role: SiteRole.USER,
        email: 'new@mail.com',
        status: 'BANNED',
      }),
    ).toEqual({ role: SiteRole.USER });
  });
});
