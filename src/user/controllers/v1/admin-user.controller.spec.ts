import { HttpStatus, RequestMethod } from '@nestjs/common';
import {
  GUARDS_METADATA,
  HTTP_CODE_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
  VERSION_METADATA,
} from '@nestjs/common/constants';
import { IS_PUBLIC_KEY } from '@shared/decorators/public.decorator';
import { SiteAdminV1Guard } from '@shared/guards/site-admin-v1.guard';
import { AdminUserControllerV1 } from 'src/user/controllers/v1/admin-user.controller';

describe('AdminUserControllerV1', () => {
  const handler: unknown = Object.getOwnPropertyDescriptor(
    AdminUserControllerV1.prototype,
    'getAdminUsers',
  )?.value;

  it('should mount at /admin/users, version 1, never public', () => {
    expect(Reflect.getMetadata(PATH_METADATA, AdminUserControllerV1)).toBe(
      'admin/users',
    );
    expect(Reflect.getMetadata(VERSION_METADATA, AdminUserControllerV1)).toBe(
      '1',
    );
    expect(
      Reflect.getMetadata(IS_PUBLIC_KEY, AdminUserControllerV1),
    ).toBeUndefined();
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler as object)).toBe(
      undefined,
    );
  });

  it('should serve GET / with 200 behind SiteAdminV1Guard', () => {
    expect(Reflect.getMetadata(METHOD_METADATA, handler as object)).toBe(
      RequestMethod.GET,
    );
    expect(Reflect.getMetadata(PATH_METADATA, handler as object)).toBe('/');
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, handler as object)).toBe(
      HttpStatus.OK,
    );
    expect(Reflect.getMetadata(GUARDS_METADATA, handler as object)).toEqual([
      SiteAdminV1Guard,
    ]);
  });
});
