import { ExecutionContext, HttpStatus } from '@nestjs/common';
import { SiteRole } from '@prisma/client';
import { ErrorCode } from '@shared/constants/api-codes';
import { SiteAdminV1Guard } from '@shared/guards/site-admin-v1.guard';

describe('SiteAdminV1Guard', () => {
  const guard = new SiteAdminV1Guard();
  const contextFor = (role: SiteRole): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user: { userId: 'user-id', role } }),
      }),
    }) as unknown as ExecutionContext;

  it.each([SiteRole.ADMIN])('should let %s through', (role) => {
    expect(guard.canActivate(contextFor(role))).toBe(true);
  });

  it.each([SiteRole.MODERATOR, SiteRole.SUPPORT, SiteRole.USER])(
    'should answer %s with the legacy 403 envelope',
    (role) => {
      expect(() => guard.canActivate(contextFor(role))).toThrow(
        expect.objectContaining({
          status: HttpStatus.FORBIDDEN,
          response: {
            status: 'error',
            statusCode: HttpStatus.FORBIDDEN,
            code: ErrorCode.FORBIDDEN,
            message: 'Forbidden: Admin access required',
          },
        }),
      );
    },
  );
});
