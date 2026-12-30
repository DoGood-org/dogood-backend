import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { AuthV1 } from '@shared/decorators/auth-v1.decorator';
import { SiteModeratorV1Guard } from '@shared/guards/site-moderator-v1.guard';
import {
  ValidationErrorResponseDto,
  V1ErrorResponseDto,
  V1SuspendedResponseDto,
} from '@shared/swagger/error-response.dto';
import { GetAdminReviewsRequestDtoV1 } from 'src/review/dtos/requests/v1/get-admin-reviews-request.dto';
import { GetAdminReviewsResponseDtoV1 } from 'src/review/dtos/responses/v1/admin-review-response.dto';
import { AdminReviewsResponseV1 } from 'src/review/interfaces/review';
import { ReviewServiceV1 } from 'src/review/services/v1/review.service';

@AuthV1()
@UseGuards(SiteModeratorV1Guard)
@ApiExtraModels(V1ErrorResponseDto, V1SuspendedResponseDto)
@Controller({ path: 'admin/users/:id/reviews', version: '1' })
export class AdminUserReviewsControllerV1 {
  constructor(private readonly reviewService: ReviewServiceV1) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'User id.' })
  @ApiOkResponse({
    type: GetAdminReviewsResponseDtoV1,
    description:
      'A page of the reviews the user wrote and the reviews about them, same filters and shape as `GET /reviews/admin/all`. ' +
      'Newest first (ties by id); deleted reviews are left out. A page past the end is an empty list.',
  })
  @ApiBadRequestResponse({
    type: ValidationErrorResponseDto,
    description:
      'Invalid query, same rules as `GET /reviews/admin/all`. `errors[].path[0]` names the field.',
  })
  @ApiUnauthorizedResponse({
    type: V1ErrorResponseDto,
    description:
      'No `accessToken` cookie ("Authentication required") or an invalid / expired one ' +
      '("Invalid or expired token"); code `AUTH_REFRESH_TOKEN_INVALID`.',
  })
  @ApiForbiddenResponse({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(V1ErrorResponseDto) },
        { $ref: getSchemaPath(V1SuspendedResponseDto) },
      ],
    },
    description:
      'Not a site moderator or admin (code `FORBIDDEN`, "Forbidden: Moderator access required"), ' +
      'email not verified (`AUTH_EMAIL_NOT_VERIFIED`), or the account is banned ' +
      '(`USER_WAS_BANNED` with `bannedUser`; the auth cookies are cleared).',
  })
  @ApiNotFoundResponse({
    type: V1ErrorResponseDto,
    description:
      'No user with this id, or it was deleted; or the admin behind the `accessToken` no longer exists ' +
      '(code `USER_NOT_FOUND`, "User not found").',
  })
  async getAdminReviewsByUserId(
    @Param('id') id: string,
    @Query() query: GetAdminReviewsRequestDtoV1,
  ): Promise<AdminReviewsResponseV1> {
    return await this.reviewService.getAdminReviewsByUserId(id, query);
  }
}
