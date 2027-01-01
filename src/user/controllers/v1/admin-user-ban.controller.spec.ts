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
import { AdminUserBanControllerV1 } from 'src/user/controllers/v1/admin-user-ban.controller';

describe('AdminUserBanControllerV1', () => {
  it('should mount at /admin/users/:id, version 1, behind SiteModeratorV1Guard', () => {
    const getMetadata = (key: string): unknown =>
      Reflect.getMetadata(key, AdminUserBanControllerV1);

    expect(getMetadata(PATH_METADATA)).toBe('admin/users/:id');
    expect(getMetadata(VERSION_METADATA)).toBe('1');
    expect(getMetadata(GUARDS_METADATA)).toEqual([SiteModeratorV1Guard]);
    expect(getMetadata(IS_AUTH_V1_KEY)).toBe(true);
    expect(getMetadata(IS_PUBLIC_KEY)).toBeUndefined();
  });

  it.each([
    ['banAdminUser', RequestMethod.POST, 'ban', HttpStatus.CREATED],
    ['unbanAdminUser', RequestMethod.DELETE, 'ban', HttpStatus.OK],
    ['getAdminUserBans', RequestMethod.GET, 'bans', HttpStatus.OK],
  ])('should serve %s, never public', (name, method, path, status) => {
    const handler = Object.getOwnPropertyDescriptor(
      AdminUserBanControllerV1.prototype,
      name,
    )?.value as object;

    expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(method);
    expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe(path);
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, handler)).toBe(status);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBeUndefined();
  });
});
