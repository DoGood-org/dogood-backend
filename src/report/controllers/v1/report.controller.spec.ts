import { ExecutionContext, HttpStatus, RequestMethod } from '@nestjs/common';
import {
  HTTP_CODE_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
  VERSION_METADATA,
} from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { BlockType, SiteRole, UserStatus } from '@prisma/client';
import { ErrorCode } from '@shared/constants/api-codes';
import { V1ApiException } from '@shared/exceptions/v1-api.exception';
import { CookieService } from '@shared/services/cookie.service';
import { TokensService } from '@shared/services/tokens.service';
import { RequestWithUser } from '@shared/types/request-with-user.interface';
import { AuthV1Guard } from 'src/auth/guards/auth-v1.guard';
import { AuthUserRowV1 } from 'src/auth/interfaces/auth';
import { AuthServiceV1 } from 'src/auth/services/v1/auth.service';
import { ReportControllerV1 } from 'src/report/controllers/v1/report.controller';

// NOTE: `jose` ships ESM only, which Jest does not transform; the guard gets a mocked TokensService anyway.
jest.mock('@shared/services/tokens.service', () => ({
  TokensService: class {},
}));

describe('ReportControllerV1', () => {
  const handler = Object.getOwnPropertyDescriptor(
    ReportControllerV1.prototype,
    'createUserReport',
  )?.value as object;

  it('should serve POST /reports/users, version 1, answering 201', () => {
    expect(Reflect.getMetadata(PATH_METADATA, ReportControllerV1)).toBe(
      'reports',
    );
    expect(Reflect.getMetadata(VERSION_METADATA, ReportControllerV1)).toBe('1');
    expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(
      RequestMethod.POST,
    );
    expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe('users');
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, handler)).toBe(
      HttpStatus.CREATED,
    );
  });

  // NOTE: runs the real AuthV1Guard against this very route, so the test fails if the route ever stops
  // requiring a logged-in, active, verified author — whatever decorator change causes it.
  describe('who may report', () => {
    const authService = {
      findAuthUser: jest.fn(),
      assertEmailVerified: jest.fn(),
    };
    const tokensService = { verifyAccessToken: jest.fn() };
    const cookieService = { getCookie: jest.fn(), clearAllCookies: jest.fn() };
    const guard = new AuthV1Guard(
      authService as unknown as AuthServiceV1,
      tokensService as unknown as TokensService,
      cookieService as unknown as CookieService,
      new Reflector(),
    );
    const activeAuthor: AuthUserRowV1 = {
      id: 'author-id',
      role: SiteRole.USER,
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      ban: null,
    };
    let request: RequestWithUser;

    const reportRouteContext = (): ExecutionContext =>
      ({
        getHandler: () => handler,
        getClass: () => ReportControllerV1,
        switchToHttp: () => ({
          getRequest: () => request,
          getResponse: () => ({}),
        }),
      }) as unknown as ExecutionContext;

    const givenLoggedInAs = (author: AuthUserRowV1): void => {
      cookieService.getCookie.mockReturnValue('access-token');
      tokensService.verifyAccessToken.mockResolvedValue({ sub: author.id });
      authService.findAuthUser.mockResolvedValue(author);
    };

    const catchV1Exception = async (
      promise: Promise<unknown>,
    ): Promise<V1ApiException> => {
      const error: unknown = await promise.catch((e: unknown) => e);

      expect(error).toBeInstanceOf(V1ApiException);

      return error as V1ApiException;
    };

    beforeEach(() => {
      jest.resetAllMocks();
      request = {} as RequestWithUser;
    });

    it('should let an active, verified author through as the request user', async () => {
      givenLoggedInAs(activeAuthor);

      await expect(guard.canActivate(reportRouteContext())).resolves.toBe(true);
      expect(request.user).toEqual({
        userId: activeAuthor.id,
        role: activeAuthor.role,
      });
    });

    it('should refuse a guest with 401', async () => {
      cookieService.getCookie.mockReturnValue(undefined);

      const error = await catchV1Exception(
        guard.canActivate(reportRouteContext()),
      );

      expect(error.getStatus()).toBe(HttpStatus.UNAUTHORIZED);
      expect(request.user).toBeUndefined();
    });

    it('should refuse an invalid or expired token with 401', async () => {
      cookieService.getCookie.mockReturnValue('access-token');
      tokensService.verifyAccessToken.mockRejectedValue(new Error('expired'));

      const error = await catchV1Exception(
        guard.canActivate(reportRouteContext()),
      );

      expect(error.getStatus()).toBe(HttpStatus.UNAUTHORIZED);
    });

    it('should refuse an author whose account is gone with 404', async () => {
      cookieService.getCookie.mockReturnValue('access-token');
      tokensService.verifyAccessToken.mockResolvedValue({ sub: 'gone-id' });
      authService.findAuthUser.mockResolvedValue(null);

      const error = await catchV1Exception(
        guard.canActivate(reportRouteContext()),
      );

      expect(error.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(error.getResponse()).toMatchObject({
        code: ErrorCode.USER_NOT_FOUND,
      });
    });

    it('should refuse a banned author with 403 USER_WAS_BANNED', async () => {
      givenLoggedInAs({
        ...activeAuthor,
        status: UserStatus.BANNED,
        ban: {
          banType: BlockType.ONE_WEEK,
          banReason: 'spam',
          banExpiresAt: new Date('2099-01-01T00:00:00Z'),
        },
      });

      const error = await catchV1Exception(
        guard.canActivate(reportRouteContext()),
      );

      expect(error.getStatus()).toBe(HttpStatus.FORBIDDEN);
      expect(error.getResponse()).toMatchObject({
        code: ErrorCode.USER_WAS_BANNED,
      });
      expect(request.user).toBeUndefined();
    });

    it('should refuse an author with an unverified email', async () => {
      const notVerified = new V1ApiException(
        HttpStatus.FORBIDDEN,
        'Email not verified',
        ErrorCode.AUTH_EMAIL_NOT_VERIFIED,
      );

      givenLoggedInAs({ ...activeAuthor, isEmailVerified: false });
      authService.assertEmailVerified.mockImplementation(
        (isEmailVerified: boolean) => {
          if (!isEmailVerified) {
            throw notVerified;
          }
        },
      );

      await expect(guard.canActivate(reportRouteContext())).rejects.toBe(
        notVerified,
      );
      expect(request.user).toBeUndefined();
    });
  });
});
