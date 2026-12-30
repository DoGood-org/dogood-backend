import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  RequestMethod,
  Type,
} from '@nestjs/common';
import {
  GUARDS_METADATA,
  HTTP_CODE_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
  VERSION_METADATA,
} from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { SiteRole, UserStatus } from '@prisma/client';
import { ErrorCode } from '@shared/constants/api-codes';
import { V1ApiException } from '@shared/exceptions/v1-api.exception';
import { CookieService } from '@shared/services/cookie.service';
import { TokensService } from '@shared/services/tokens.service';
import { RequestWithUser } from '@shared/types/request-with-user.interface';
import { AuthV1Guard } from 'src/auth/guards/auth-v1.guard';
import { AuthUserRowV1 } from 'src/auth/interfaces/auth';
import { AuthServiceV1 } from 'src/auth/services/v1/auth.service';
import { AdminTaskControllerV1 } from 'src/task/controllers/v1/admin-task.controller';

// NOTE: `jose` ships ESM only, which Jest does not transform; the guard gets a mocked TokensService anyway.
jest.mock('@shared/services/tokens.service', () => ({
  TokensService: class {},
}));

const handlerOf = (name: string): object =>
  Object.getOwnPropertyDescriptor(AdminTaskControllerV1.prototype, name)
    ?.value as object;

const routes: [string, RequestMethod, string][] = [
  ['getAdminTasks', RequestMethod.GET, '/'],
  ['getAdminTask', RequestMethod.GET, ':id'],
  ['updateAdminTaskStatus', RequestMethod.PATCH, ':id'],
  ['deleteAdminTask', RequestMethod.DELETE, ':id'],
];

describe('AdminTaskControllerV1', () => {
  it('should mount at /admin/tasks, version 1', () => {
    expect(Reflect.getMetadata(PATH_METADATA, AdminTaskControllerV1)).toBe(
      'admin/tasks',
    );
    expect(Reflect.getMetadata(VERSION_METADATA, AdminTaskControllerV1)).toBe(
      '1',
    );
  });

  it.each(routes)('should serve %s as %s %s with 200', (name, method, path) => {
    const handler = handlerOf(name);

    expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(method);
    expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe(path);
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, handler)).toBe(
      HttpStatus.OK,
    );
  });

  // NOTE: runs the global AuthV1Guard and then every guard the route declares, the way Nest does, so the test
  // keeps failing if any route stops being staff-only — however the decorators get rearranged.
  describe('who may use the admin task routes', () => {
    const authService = {
      findAuthUser: jest.fn(),
      assertEmailVerified: jest.fn(),
    };
    const tokensService = { verifyAccessToken: jest.fn() };
    const cookieService = { getCookie: jest.fn(), clearAllCookies: jest.fn() };
    const authGuard = new AuthV1Guard(
      authService as unknown as AuthServiceV1,
      tokensService as unknown as TokensService,
      cookieService as unknown as CookieService,
      new Reflector(),
    );
    let request: RequestWithUser;

    const contextFor = (handler: object): ExecutionContext =>
      ({
        getHandler: () => handler,
        getClass: () => AdminTaskControllerV1,
        switchToHttp: () => ({
          getRequest: () => request,
          getResponse: () => ({}),
        }),
      }) as unknown as ExecutionContext;

    const runGuards = async (handler: object): Promise<void> => {
      const context = contextFor(handler);
      const declaredGuards = [
        ...((Reflect.getMetadata(GUARDS_METADATA, AdminTaskControllerV1) ??
          []) as Type<CanActivate>[]),
        ...((Reflect.getMetadata(GUARDS_METADATA, handler) ??
          []) as Type<CanActivate>[]),
      ];

      await authGuard.canActivate(context);

      for (const GuardClass of declaredGuards) {
        await new GuardClass().canActivate(context);
      }
    };

    const givenLoggedInAs = (role: SiteRole): void => {
      const user: AuthUserRowV1 = {
        id: `${role}-id`,
        role,
        status: UserStatus.ACTIVE,
        isEmailVerified: true,
        ban: null,
      };

      cookieService.getCookie.mockReturnValue('access-token');
      tokensService.verifyAccessToken.mockResolvedValue({ sub: user.id });
      authService.findAuthUser.mockResolvedValue(user);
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

    describe.each(routes)('%s', (name) => {
      const handler = handlerOf(name);

      it.each([SiteRole.ADMIN, SiteRole.MODERATOR])(
        'should let %s through',
        async (role) => {
          givenLoggedInAs(role);

          await expect(runGuards(handler)).resolves.toBeUndefined();
        },
      );

      it.each([SiteRole.SUPPORT, SiteRole.USER])(
        'should refuse %s with 403 FORBIDDEN',
        async (role) => {
          givenLoggedInAs(role);

          const error = await catchV1Exception(runGuards(handler));

          expect(error.getStatus()).toBe(HttpStatus.FORBIDDEN);
          expect(error.getResponse()).toMatchObject({
            code: ErrorCode.FORBIDDEN,
            message: 'Forbidden: Moderator access required',
          });
        },
      );

      it('should refuse a guest with 401', async () => {
        cookieService.getCookie.mockReturnValue(undefined);

        const error = await catchV1Exception(runGuards(handler));

        expect(error.getStatus()).toBe(HttpStatus.UNAUTHORIZED);
      });
    });
  });
});
