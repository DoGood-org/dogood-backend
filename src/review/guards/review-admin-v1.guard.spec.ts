import { ExecutionContext, HttpStatus } from '@nestjs/common';
import { SiteRole } from '@prisma/client';
import { ReviewAdminV1Guard } from 'src/review/guards/review-admin-v1.guard';

describe('ReviewAdminV1Guard', () => {
  const guard = new ReviewAdminV1Guard();
  const contextFor = (role: SiteRole): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user: { userId: 'user-id', role } }),
      }),
    }) as unknown as ExecutionContext;

  it.each([SiteRole.ADMIN, SiteRole.MODERATOR])(
    'should let %s through',
    (role) => {
      expect(guard.canActivate(contextFor(role))).toBe(true);
    },
  );

  it.each([SiteRole.SUPPORT, SiteRole.USER])(
    'should answer %s with the codeless legacy 403',
    (role) => {
      expect(() => guard.canActivate(contextFor(role))).toThrow(
        expect.objectContaining({
          status: HttpStatus.FORBIDDEN,
          response: {
            status: 'error',
            statusCode: HttpStatus.FORBIDDEN,
            code: null,
            message: 'Access denied. Admins only.',
          },
        }),
      );
    },
  );
});
