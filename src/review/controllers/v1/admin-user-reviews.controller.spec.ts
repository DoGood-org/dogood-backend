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
import { AdminUserReviewsControllerV1 } from 'src/review/controllers/v1/admin-user-reviews.controller';

// NOTE: `jose` ships ESM only, which Jest does not transform; the tokens are not used here.
jest.mock('@shared/services/tokens.service', () => ({
  TokensService: class {},
}));

describe('AdminUserReviewsControllerV1', () => {
  const handler = Object.getOwnPropertyDescriptor(
    AdminUserReviewsControllerV1.prototype,
    'getAdminReviewsByUserId',
  )?.value as object;

  it('should serve GET /admin/users/:id/reviews, version 1, with 200', () => {
    expect(
      Reflect.getMetadata(PATH_METADATA, AdminUserReviewsControllerV1),
    ).toBe('admin/users/:id/reviews');
    expect(
      Reflect.getMetadata(VERSION_METADATA, AdminUserReviewsControllerV1),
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
      Reflect.getMetadata(IS_AUTH_V1_KEY, AdminUserReviewsControllerV1),
    ).toBe(true);
    expect(
      Reflect.getMetadata(GUARDS_METADATA, AdminUserReviewsControllerV1),
    ).toEqual([SiteModeratorV1Guard]);

    for (const target of [AdminUserReviewsControllerV1, handler]) {
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, target)).toBeUndefined();
    }
  });
});
