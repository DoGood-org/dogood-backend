import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiOkResponse,
} from '@nestjs/swagger';
import { AuthV1 } from '@shared/decorators/auth-v1.decorator';
import { Public } from '@shared/decorators/public.decorator';
import { AuthUser, User } from '@shared/decorators/user.decorator';
import { ValidationErrorResponseDto } from '@shared/swagger/error-response.dto';
import { CreateOrganizationReviewRequestDtoV1 } from 'src/review/dtos/requests/v1/create-organization-review-request.dto';
import { CreatePlatformReviewRequestDtoV1 } from 'src/review/dtos/requests/v1/create-platform-review-request.dto';
import { CreateUserReviewRequestDtoV1 } from 'src/review/dtos/requests/v1/create-user-review-request.dto';
import { GetAdminReviewsRequestDtoV1 } from 'src/review/dtos/requests/v1/get-admin-reviews-request.dto';
import { ModerateReviewRequestDtoV1 } from 'src/review/dtos/requests/v1/moderate-review-request.dto';
import { UpdateReviewRequestDtoV1 } from 'src/review/dtos/requests/v1/update-review-request.dto';
import { ReviewAdminV1Guard } from 'src/review/guards/review-admin-v1.guard';
import {
  AdminReviewListItemV1,
  AdminReviewsResponseV1,
  PlatformReviewListV1,
  ReviewDeletedResponseV1,
  ReviewListV1,
  ReviewResponseV1,
  ReviewV1,
  UpdatedReviewV1,
} from 'src/review/interfaces/review';
import { ReviewServiceV1 } from 'src/review/services/v1/review.service';
import {
  GetAdminReviewResponseDtoV1,
  GetAdminReviewsResponseDtoV1,
} from 'src/review/dtos/responses/v1/admin-review-response.dto';
import {
  GetPlatformReviewsResponseDtoV1,
  GetReviewsResponseDtoV1,
} from 'src/review/dtos/responses/v1/get-reviews-response.dto';
import {
  DeleteReviewResponseDtoV1,
  ReviewResponseDtoV1,
  UpdateReviewResponseDtoV1,
} from 'src/review/dtos/responses/v1/review-response.dto';

@AuthV1()
@Controller({ path: 'reviews', version: '1' })
export class ReviewControllerV1 {
  constructor(private readonly reviewService: ReviewServiceV1) {}

  @Get('admin/all')
  @UseGuards(ReviewAdminV1Guard)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: GetAdminReviewsResponseDtoV1,
    description:
      'A page of reviews matching all given filters, newest first (ties by id); deleted reviews are left out. ' +
      '`pagination.total` counts the filtered reviews. A page past the end is an empty list.',
  })
  @ApiBadRequestResponse({
    type: ValidationErrorResponseDto,
    description:
      'Invalid query: unknown type / status, target_id not a UUID, rating outside 1..5, ' +
      'a date that is not ISO, finishTo earlier than startFrom, a blank search, page < 1, limit outside 1..20. ' +
      '`errors[].path[0]` names the field.',
  })
  async getAdminReviews(
    @Query() query: GetAdminReviewsRequestDtoV1,
  ): Promise<AdminReviewsResponseV1> {
    return await this.reviewService.getAdminReviews(query);
  }

  // NOTE: declared after `admin/all`, or `:id` swallows it.
  @Get('admin/:id')
  @UseGuards(ReviewAdminV1Guard)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: GetAdminReviewResponseDtoV1 })
  async getAdminReview(
    @Param('id') id: string,
  ): Promise<ReviewResponseV1<AdminReviewListItemV1>> {
    return await this.reviewService.getAdminReview(id);
  }

  @Public()
  @Get('platform')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: GetPlatformReviewsResponseDtoV1 })
  async getPlatformReviews(): Promise<ReviewResponseV1<PlatformReviewListV1>> {
    return await this.reviewService.getPlatformReviews();
  }

  @Patch('admin/:id/status')
  @UseGuards(ReviewAdminV1Guard)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: ReviewResponseDtoV1 })
  async moderateReview(
    @Param('id') id: string,
    @Body() dto: ModerateReviewRequestDtoV1,
  ): Promise<ReviewResponseV1<ReviewV1>> {
    return await this.reviewService.moderateReview(id, dto);
  }

  @Public()
  @Get('users/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: GetReviewsResponseDtoV1 })
  async getUserReviews(
    @Param('id') id: string,
  ): Promise<ReviewResponseV1<ReviewListV1>> {
    return await this.reviewService.getUserReviews(id);
  }

  @Public()
  @Get('organizations/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: GetReviewsResponseDtoV1 })
  async getOrganizationReviews(
    @Param('id') id: string,
  ): Promise<ReviewResponseV1<ReviewListV1>> {
    return await this.reviewService.getOrganizationReviews(id);
  }

  @Post('users')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: ReviewResponseDtoV1 })
  async createUserReview(
    @User('id') userId: string,
    @Body() dto: CreateUserReviewRequestDtoV1,
  ): Promise<ReviewResponseV1<ReviewV1>> {
    return await this.reviewService.createUserReview(userId, dto);
  }

  @Post('organizations')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: ReviewResponseDtoV1 })
  async createOrganizationReview(
    @User('id') userId: string,
    @Body() dto: CreateOrganizationReviewRequestDtoV1,
  ): Promise<ReviewResponseV1<ReviewV1>> {
    return await this.reviewService.createOrganizationReview(userId, dto);
  }

  @Post('platform')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: ReviewResponseDtoV1 })
  async createPlatformReview(
    @User('id') userId: string,
    @Body() dto: CreatePlatformReviewRequestDtoV1,
  ): Promise<ReviewResponseV1<ReviewV1>> {
    return await this.reviewService.createPlatformReview(userId, dto);
  }

  @Post(':taskId/users')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: ReviewResponseDtoV1 })
  async createTaskUserReview(
    @User('id') userId: string,
    @Param('taskId') taskId: string,
    @Body() dto: CreateUserReviewRequestDtoV1,
  ): Promise<ReviewResponseV1<ReviewV1>> {
    return await this.reviewService.createTaskUserReview(userId, taskId, dto);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: UpdateReviewResponseDtoV1 })
  async updateReview(
    @User('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateReviewRequestDtoV1,
  ): Promise<ReviewResponseV1<UpdatedReviewV1>> {
    return await this.reviewService.updateReview(id, userId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: DeleteReviewResponseDtoV1 })
  async deleteReview(
    @User() user: AuthUser,
    @Param('id') id: string,
  ): Promise<ReviewDeletedResponseV1> {
    const { id: userId, role } = user;

    return await this.reviewService.deleteReview(id, userId, role);
  }
}
