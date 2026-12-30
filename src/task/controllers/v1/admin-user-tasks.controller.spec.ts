import { HttpStatus, RequestMethod } from '@nestjs/common';
import {
  GUARDS_METADATA,
  HTTP_CODE_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
  VERSION_METADATA,
} from '@nestjs/common/constants';
import { IS_AUTH_V1_KEY } from '@shared/decorators/auth-v1.decorator';
import { IS_PUBLIC_KEY } from '@shared/decorators/public.decorator';
import { SiteModeratorV1Guard } from '@shared/guards/site-moderator-v1.guard';
import { AdminUserTasksControllerV1 } from 'src/task/controllers/v1/admin-user-tasks.controller';

// NOTE: `jose` ships ESM only, which Jest does not transform; the tokens are not used here.
jest.mock('@shared/services/tokens.service', () => ({
  TokensService: class {},
}));

describe('AdminUserTasksControllerV1', () => {
  const handler = Object.getOwnPropertyDescriptor(
    AdminUserTasksControllerV1.prototype,
    'getAdminTasksByUserId',
  )?.value as object;

  it('should serve GET /admin/users/:id/tasks, version 1, with 200', () => {
    expect(Reflect.getMetadata(PATH_METADATA, AdminUserTasksControllerV1)).toBe(
      'admin/users/:id/tasks',
    );
    expect(
      Reflect.getMetadata(VERSION_METADATA, AdminUserTasksControllerV1),
    ).toBe('1');
    expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(
      RequestMethod.GET,
    );
    expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe('/');
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, handler)).toBe(
      HttpStatus.OK,
    );
  });

  it('should be open to site moderators and admins only', () => {
    expect(
      Reflect.getMetadata(IS_AUTH_V1_KEY, AdminUserTasksControllerV1),
    ).toBe(true);
    expect(
      Reflect.getMetadata(GUARDS_METADATA, AdminUserTasksControllerV1),
    ).toEqual([SiteModeratorV1Guard]);

    for (const target of [AdminUserTasksControllerV1, handler]) {
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, target)).toBeUndefined();
    }
  });
});
