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
import { SiteModeratorV1Guard } from '@shared/guards/site-moderator-v1.guard';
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

  it('should serve GET / with 200 behind SiteModeratorV1Guard', () => {
    expect(Reflect.getMetadata(METHOD_METADATA, handler as object)).toBe(
      RequestMethod.GET,
    );
    expect(Reflect.getMetadata(PATH_METADATA, handler as object)).toBe('/');
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, handler as object)).toBe(
      HttpStatus.OK,
    );
    expect(Reflect.getMetadata(GUARDS_METADATA, handler as object)).toEqual([
      SiteModeratorV1Guard,
    ]);
  });

  it('should serve PATCH /:id with 200 behind SiteAdminV1Guard, never public', () => {
    const patchHandler = Object.getOwnPropertyDescriptor(
      AdminUserControllerV1.prototype,
      'updateAdminUserRole',
    )?.value as object;

    expect(Reflect.getMetadata(METHOD_METADATA, patchHandler)).toBe(
      RequestMethod.PATCH,
    );
    expect(Reflect.getMetadata(PATH_METADATA, patchHandler)).toBe(':id');
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, patchHandler)).toBe(
      HttpStatus.OK,
    );
    expect(Reflect.getMetadata(GUARDS_METADATA, patchHandler)).toEqual([
      SiteAdminV1Guard,
    ]);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, patchHandler)).toBeUndefined();
  });

  it('should serve DELETE /:id with 200 behind SiteModeratorV1Guard, never public', () => {
    const deleteHandler = Object.getOwnPropertyDescriptor(
      AdminUserControllerV1.prototype,
      'deleteAdminUser',
    )?.value as object;

    expect(Reflect.getMetadata(METHOD_METADATA, deleteHandler)).toBe(
      RequestMethod.DELETE,
    );
    expect(Reflect.getMetadata(PATH_METADATA, deleteHandler)).toBe(':id');
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, deleteHandler)).toBe(
      HttpStatus.OK,
    );
    expect(Reflect.getMetadata(GUARDS_METADATA, deleteHandler)).toEqual([
      SiteModeratorV1Guard,
    ]);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, deleteHandler)).toBeUndefined();
  });
});
