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
import { AdminUserReportsControllerV1 } from 'src/report/controllers/v1/admin-user-reports.controller';

// NOTE: `jose` ships ESM only, which Jest does not transform; the tokens are not used here.
jest.mock('@shared/services/tokens.service', () => ({
  TokensService: class {},
}));

describe('AdminUserReportsControllerV1', () => {
  const handler = Object.getOwnPropertyDescriptor(
    AdminUserReportsControllerV1.prototype,
    'getAdminReportsByUserId',
  )?.value as object;

  it('should serve GET /admin/users/:id/reports, version 1, with 200', () => {
    expect(
      Reflect.getMetadata(PATH_METADATA, AdminUserReportsControllerV1),
    ).toBe('admin/users/:id/reports');
    expect(
      Reflect.getMetadata(VERSION_METADATA, AdminUserReportsControllerV1),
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
      Reflect.getMetadata(IS_AUTH_V1_KEY, AdminUserReportsControllerV1),
    ).toBe(true);
    expect(
      Reflect.getMetadata(GUARDS_METADATA, AdminUserReportsControllerV1),
    ).toEqual([SiteModeratorV1Guard]);

    for (const target of [AdminUserReportsControllerV1, handler]) {
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, target)).toBeUndefined();
    }
  });
});
