import { HttpStatus } from '@nestjs/common';
import {
  EntityType,
  HostType,
  MembershipStatus,
  NotificationType,
  OrganizationRole,
  Prisma,
  ReviewAuthorType,
  ReviewStatus,
  SiteRole,
} from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { ErrorCode, SuccessCode } from '@shared/constants/api-codes';
import { NotificationServiceV2 } from 'src/notification/services/v2/notification.service';
import { AdminReviewTypeV1 } from 'src/review/interfaces/review';
import { ReviewMapperV1 } from 'src/review/mappers/v1/review.mapper';
import { ReviewServiceV1 } from 'src/review/services/v1/review.service';
import { AdminUserServiceV1 } from 'src/user/services/v1/admin-user.service';

const reviewDelegate = (): Record<string, jest.Mock> => ({
  findFirst: jest.fn(),
  findMany: jest.fn(),
  count: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
});

// NOTE: `jose` ships ESM only, which Jest does not transform; it is reached through the notification service's
// realtime gateway, which these tests mock anyway.
jest.mock('@shared/services/tokens.service', () => ({
  TokensService: class {},
}));

describe('ReviewServiceV1', () => {
  const prisma = {
    userReview: reviewDelegate(),
    organizationReview: reviewDelegate(),
    taskReview: reviewDelegate(),
    systemReview: reviewDelegate(),
    user: { findFirst: jest.fn() },
    organization: { findFirst: jest.fn() },
    task: { findFirst: jest.fn() },
  };
  const notificationService = { createNotification: jest.fn() };
  const adminUserService = { assertAdminUserExists: jest.fn() };
  const service = new ReviewServiceV1(
    prisma as unknown as PrismaService,
    notificationService as unknown as NotificationServiceV2,
    new ReviewMapperV1(),
    adminUserService as unknown as AdminUserServiceV1,
  );
  const authorId = 'author-id';
  const targetUserId = '11111111-1111-4111-8111-111111111111';
  const createdAt = new Date('2026-09-24T10:00:00Z');
  const updatedAt = new Date('2026-09-24T11:00:00Z');
  const reviewRecord = {
    id: 'review-id',
    rating: 5,
    comment: null,
    authorType: ReviewAuthorType.USER,
    authorUserId: authorId,
    authorOrganizationId: null,
    status: ReviewStatus.PENDING,
    createdAt,
    updatedAt,
  };
  const reviewSelect = {
    id: true,
    rating: true,
    comment: true,
    authorType: true,
    authorUserId: true,
    authorOrganizationId: true,
    status: true,
    createdAt: true,
    updatedAt: true,
  };
  const authorSelect = {
    authorUser: {
      select: {
        id: true,
        name: true,
        userProfile: { select: { avatar: true } },
      },
    },
    authorOrganization: { select: { id: true, name: true, avatarUrl: true } },
  };
  const adminAuthorSelect = {
    authorUser: {
      select: {
        id: true,
        name: true,
        email: true,
        userProfile: { select: { avatar: true } },
      },
    },
    authorOrganization: {
      select: { id: true, name: true, avatarUrl: true, email: true },
    },
  };
  const adminListRecord = (id: string, createdAtIso: string): object => ({
    ...reviewRecord,
    id,
    createdAt: new Date(createdAtIso),
    authorUser: {
      id: authorId,
      name: 'Author',
      email: 'author@example.com',
      userProfile: { avatar: 'a.png' },
    },
    authorOrganization: null,
  });
  const listOrderBy = [
    { createdAt: Prisma.SortOrder.desc },
    { id: Prisma.SortOrder.asc },
  ];
  const listRecord = (id: string, createdAtIso: string): object => ({
    ...reviewRecord,
    id,
    createdAt: new Date(createdAtIso),
    authorUser: {
      id: authorId,
      name: 'Author',
      userProfile: { avatar: 'a.png' },
    },
    authorOrganization: null,
  });
  const lookupAs = (
    table: 'userReview' | 'organizationReview' | 'taskReview' | 'systemReview',
    authorUserId: string | null = authorId,
  ): void => {
    for (const delegate of [
      prisma.userReview,
      prisma.organizationReview,
      prisma.taskReview,
      prisma.systemReview,
    ]) {
      delegate.findFirst.mockResolvedValue(null);
    }

    prisma[table].findFirst.mockResolvedValue({ authorUserId });
  };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  describe('createUserReview', () => {
    const data = { targetUserId, rating: 4, comment: 'Nice' };

    it('should reject a self review with 400 before any query', async () => {
      await expect(
        service.createUserReview(targetUserId, data),
      ).rejects.toMatchObject({
        status: HttpStatus.BAD_REQUEST,
        response: {
          code: ErrorCode.REVIEW_SELF_FORBIDDEN,
          message: '❌ You cannot leave a review for yourself',
        },
      });
      expect(prisma.userReview.findFirst).not.toHaveBeenCalled();
    });

    it('should reject a duplicate USER review with 409 before the target lookup', async () => {
      prisma.userReview.findFirst.mockResolvedValue({ id: 'existing' });

      await expect(
        service.createUserReview(authorId, data),
      ).rejects.toMatchObject({
        status: HttpStatus.CONFLICT,
        response: {
          code: ErrorCode.REVIEW_ALREADY_EXISTS,
          message: '❌ You have already left a review for this user',
        },
      });
      expect(prisma.userReview.findFirst).toHaveBeenCalledWith({
        where: {
          authorType: ReviewAuthorType.USER,
          authorUserId: authorId,
          targetUserId,
          deletedAt: null,
        },
        select: { id: true },
      });
      expect(prisma.user.findFirst).not.toHaveBeenCalled();
    });

    it('should answer a missing target with a codeless 404', async () => {
      prisma.userReview.findFirst.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.createUserReview(authorId, data),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        response: {
          status: 'error',
          statusCode: HttpStatus.NOT_FOUND,
          code: null,
          message: 'Target user not found',
        },
      });
      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: { id: targetUserId, deletedAt: null },
        select: { id: true },
      });
    });

    it('should create a PENDING USER review and synthesize targetType', async () => {
      prisma.userReview.findFirst.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue({ id: targetUserId });
      prisma.userReview.create.mockResolvedValue({
        ...reviewRecord,
        targetUserId,
      });

      const result = await service.createUserReview(authorId, {
        targetUserId,
        rating: 4,
      });

      expect(prisma.userReview.create).toHaveBeenCalledWith({
        data: {
          rating: 4,
          comment: null,
          authorType: ReviewAuthorType.USER,
          authorUserId: authorId,
          targetUserId,
          status: ReviewStatus.PENDING,
        },
        select: { ...reviewSelect, targetUserId: true },
      });
      expect(result).toEqual({
        status: 'success',
        code: SuccessCode.REVIEW_CREATED,
        data: { ...reviewRecord, targetType: 'USER', targetUserId },
      });
    });
  });

  describe('createTaskUserReview', () => {
    const data = { targetUserId, rating: 3 };

    it('should check self before the task', async () => {
      await expect(
        service.createTaskUserReview(targetUserId, 'task-id', data),
      ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
      expect(prisma.task.findFirst).not.toHaveBeenCalled();
    });

    it('should answer a missing task with 404 REVIEW_NOT_FOUND', async () => {
      prisma.task.findFirst.mockResolvedValue(null);

      await expect(
        service.createTaskUserReview(authorId, 'task-id', data),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        response: {
          code: ErrorCode.REVIEW_NOT_FOUND,
          message: '❌ Task not found',
        },
      });
      expect(prisma.task.findFirst).toHaveBeenCalledWith({
        where: { id: 'task-id', deletedAt: null },
        select: {
          host: { select: { type: true, userId: true } },
          participants: {
            where: { userId: targetUserId, deletedAt: null },
            select: { id: true },
          },
        },
      });
    });

    it.each([
      ['another user host', { type: HostType.USER, userId: 'someone-else' }],
      ['an organization host', { type: HostType.ORGANIZATION, userId: null }],
    ])('should reject %s with 403 REVIEW_FORBIDDEN', async (_label, host) => {
      prisma.task.findFirst.mockResolvedValue({
        host,
        participants: [{ id: 'participant-id' }],
      });

      await expect(
        service.createTaskUserReview(authorId, 'task-id', data),
      ).rejects.toMatchObject({
        status: HttpStatus.FORBIDDEN,
        response: {
          code: ErrorCode.REVIEW_FORBIDDEN,
          message: '❌ Only the host of the task can leave reviews',
        },
      });
      expect(prisma.userReview.findFirst).not.toHaveBeenCalled();
    });

    it('should reject a target who did not take part in the task with 403 REVIEW_FORBIDDEN', async () => {
      prisma.task.findFirst.mockResolvedValue({
        host: { type: HostType.USER, userId: authorId },
        participants: [],
      });

      await expect(
        service.createTaskUserReview(authorId, 'task-id', data),
      ).rejects.toMatchObject({
        status: HttpStatus.FORBIDDEN,
        response: {
          code: ErrorCode.REVIEW_FORBIDDEN,
          message: '❌ The user did not take part in this task',
        },
      });
      expect(prisma.userReview.findFirst).not.toHaveBeenCalled();
    });

    it('should check duplicates among HOST reviews only and create a HOST review', async () => {
      prisma.task.findFirst.mockResolvedValue({
        host: { type: HostType.USER, userId: authorId },
        participants: [{ id: 'participant-id' }],
      });
      prisma.userReview.findFirst.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue({ id: targetUserId });
      prisma.userReview.create.mockResolvedValue({
        ...reviewRecord,
        authorType: ReviewAuthorType.HOST,
        targetUserId,
      });

      await service.createTaskUserReview(authorId, 'task-id', data);

      expect(prisma.userReview.findFirst).toHaveBeenCalledWith({
        where: {
          authorType: ReviewAuthorType.HOST,
          authorUserId: authorId,
          targetUserId,
          deletedAt: null,
        },
        select: { id: true },
      });
      expect(prisma.userReview.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ authorType: ReviewAuthorType.HOST }),
        }),
      );
    });

    it('should reject a second HOST review with 409 before the target lookup', async () => {
      prisma.task.findFirst.mockResolvedValue({
        host: { type: HostType.USER, userId: authorId },
        participants: [{ id: 'participant-id' }],
      });
      prisma.userReview.findFirst.mockResolvedValue({ id: 'existing' });

      await expect(
        service.createTaskUserReview(authorId, 'task-id', data),
      ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
      expect(prisma.user.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('createOrganizationReview', () => {
    const targetOrganizationId = '22222222-2222-4222-8222-222222222222';
    const data = { targetOrganizationId, rating: 5, comment: 'Great' };

    it('should reject a duplicate with 409 before the organization lookup', async () => {
      prisma.organizationReview.findFirst.mockResolvedValue({ id: 'existing' });

      await expect(
        service.createOrganizationReview(authorId, data),
      ).rejects.toMatchObject({
        status: HttpStatus.CONFLICT,
        response: {
          code: ErrorCode.REVIEW_ALREADY_EXISTS,
          message: '❌ You have already left a review for this organization',
        },
      });
      expect(prisma.organization.findFirst).not.toHaveBeenCalled();
    });

    it('should answer a missing organization with a codeless 404', async () => {
      prisma.organizationReview.findFirst.mockResolvedValue(null);
      prisma.organization.findFirst.mockResolvedValue(null);

      await expect(
        service.createOrganizationReview(authorId, data),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        response: { code: null, message: 'Organization not found' },
      });
    });

    it('should create a PENDING organization review', async () => {
      prisma.organizationReview.findFirst.mockResolvedValue(null);
      prisma.organization.findFirst.mockResolvedValue({
        id: targetOrganizationId,
      });
      prisma.organizationReview.create.mockResolvedValue({
        ...reviewRecord,
        targetOrganizationId,
      });

      const result = await service.createOrganizationReview(authorId, data);

      expect(prisma.organizationReview.create).toHaveBeenCalledWith({
        data: {
          rating: 5,
          comment: 'Great',
          authorType: ReviewAuthorType.USER,
          authorUserId: authorId,
          targetOrganizationId,
          status: ReviewStatus.PENDING,
        },
        select: { ...reviewSelect, targetOrganizationId: true },
      });
      expect(result.data).toMatchObject({
        targetType: 'ORGANIZATION',
        targetOrganizationId,
      });
    });
  });

  describe('createPlatformReview', () => {
    it('should reject a duplicate platform review with 409', async () => {
      prisma.systemReview.findFirst.mockResolvedValue({ id: 'existing' });

      await expect(
        service.createPlatformReview(authorId, { rating: 5 }),
      ).rejects.toMatchObject({
        status: HttpStatus.CONFLICT,
        response: {
          code: ErrorCode.REVIEW_ALREADY_EXISTS,
          message: '❌ You have already left a review for this platform',
        },
      });
      expect(prisma.systemReview.findFirst).toHaveBeenCalledWith({
        where: {
          authorType: ReviewAuthorType.USER,
          authorUserId: authorId,
          deletedAt: null,
        },
        select: { id: true },
      });
    });

    it('should create a PENDING system review with targetType PLATFORM', async () => {
      prisma.systemReview.findFirst.mockResolvedValue(null);
      prisma.systemReview.create.mockResolvedValue(reviewRecord);

      const result = await service.createPlatformReview(authorId, {
        rating: 5,
      });

      expect(result).toEqual({
        status: 'success',
        code: SuccessCode.REVIEW_CREATED,
        data: { ...reviewRecord, targetType: 'PLATFORM' },
      });
    });
  });

  describe('public lists', () => {
    it('should list approved reviews of a user', async () => {
      prisma.userReview.findMany.mockResolvedValue([
        { ...listRecord('r-1', '2026-09-24T10:00:00Z'), targetUserId },
      ]);

      const result = await service.getUserReviews(targetUserId);

      expect(prisma.userReview.findMany).toHaveBeenCalledWith({
        where: { targetUserId, status: ReviewStatus.APPROVED, deletedAt: null },
        orderBy: listOrderBy,
        select: { ...reviewSelect, targetUserId: true, ...authorSelect },
      });
      expect(result.code).toBe(SuccessCode.REVIEWS_RETRIEVED);
      expect(result.data.reviews[0]).toMatchObject({
        id: 'r-1',
        targetType: 'USER',
        author: { id: authorId, name: 'Author', avatar: 'a.png' },
      });
      expect(result.data.reviews[0]).not.toHaveProperty('authorUser');
    });

    it('should list approved reviews of an organization', async () => {
      prisma.organizationReview.findMany.mockResolvedValue([]);

      await service.getOrganizationReviews('org-id');

      expect(prisma.organizationReview.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            targetOrganizationId: 'org-id',
            status: ReviewStatus.APPROVED,
            deletedAt: null,
          },
        }),
      );
    });

    it('should list only approved system reviews for the platform with the author location', async () => {
      prisma.systemReview.findMany.mockResolvedValue([
        {
          ...listRecord('r-1', '2026-09-24T10:00:00Z'),
          authorUser: {
            id: authorId,
            name: 'Author',
            userProfile: { avatar: 'a.png' },
            userLocation: { location: { region: 'Kyiv Oblast', city: 'Kyiv' } },
          },
        },
      ]);

      const result = await service.getPlatformReviews();

      expect(prisma.systemReview.findMany).toHaveBeenCalledWith({
        where: { status: ReviewStatus.APPROVED, deletedAt: null },
        orderBy: listOrderBy,
        select: {
          ...reviewSelect,
          authorUser: {
            select: {
              id: true,
              name: true,
              userProfile: { select: { avatar: true } },
              userLocation: {
                select: { location: { select: { region: true, city: true } } },
              },
            },
          },
          authorOrganization: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              location: { select: { region: true, city: true } },
            },
          },
        },
      });
      expect(prisma.userReview.findMany).not.toHaveBeenCalled();
      expect(result.data.reviews[0].author).toEqual({
        id: authorId,
        name: 'Author',
        avatar: 'a.png',
        location: { region: 'Kyiv Oblast', city: 'Kyiv' },
      });
    });
  });

  describe('getAdminReviews', () => {
    beforeEach(() => {
      for (const delegate of [
        prisma.userReview,
        prisma.organizationReview,
        prisma.taskReview,
        prisma.systemReview,
      ]) {
        delegate.count.mockResolvedValue(1);
      }
    });

    it('should filter user reviews by target_id and status', async () => {
      prisma.userReview.findMany.mockResolvedValue([]);

      await service.getAdminReviews({
        type: AdminReviewTypeV1.USER,
        status: ReviewStatus.REJECTED,
        target_id: targetUserId,
      });

      expect(prisma.userReview.findMany).toHaveBeenCalledWith({
        where: {
          targetUserId,
          status: ReviewStatus.REJECTED,
          deletedAt: null,
        },
        orderBy: listOrderBy,
        skip: 0,
        take: 20,
        select: {
          ...reviewSelect,
          targetUserId: true,
          ...adminAuthorSelect,
          targetUser: {
            select: {
              id: true,
              name: true,
              userProfile: { select: { avatar: true } },
            },
          },
        },
      });
      expect(prisma.organizationReview.findMany).not.toHaveBeenCalled();
    });

    it('should return the author email and the target in each item', async () => {
      prisma.organizationReview.findMany.mockResolvedValue([
        {
          ...adminListRecord('r-1', '2026-09-24T10:00:00Z'),
          targetOrganizationId: 'org-id',
          targetOrganization: { id: 'org-id', name: 'Org', avatarUrl: null },
        },
      ]);

      const result = await service.getAdminReviews({
        type: AdminReviewTypeV1.ORGANIZATION,
      });

      expect(prisma.organizationReview.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          select: {
            ...reviewSelect,
            targetOrganizationId: true,
            ...adminAuthorSelect,
            targetOrganization: {
              select: { id: true, name: true, avatarUrl: true },
            },
          },
        }),
      );
      expect(result.data.reviews[0]).toMatchObject({
        id: 'r-1',
        targetType: 'ORGANIZATION',
        targetName: { id: 'org-id', name: 'Org', avatar: null },
        author: {
          id: authorId,
          name: 'Author',
          avatar: 'a.png',
          email: 'author@example.com',
        },
      });
      expect(result.data.reviews[0]).not.toHaveProperty('targetOrganization');
    });

    it('should ignore target_id for platform reviews', async () => {
      prisma.systemReview.findMany.mockResolvedValue([]);

      await service.getAdminReviews({
        type: AdminReviewTypeV1.PLATFORM,
        target_id: targetUserId,
      });

      expect(prisma.systemReview.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: undefined, deletedAt: null },
        }),
      );
    });

    it('should merge all four tables newest first without a type', async () => {
      prisma.userReview.findMany.mockResolvedValue([
        adminListRecord('b', '2026-09-20T00:00:00Z'),
      ]);
      prisma.organizationReview.findMany.mockResolvedValue([
        adminListRecord('d', '2026-09-23T00:00:00Z'),
      ]);
      prisma.taskReview.findMany.mockResolvedValue([
        {
          ...adminListRecord('c', '2026-09-20T00:00:00Z'),
          taskId: 't',
          hostId: 'h',
        },
      ]);
      prisma.systemReview.findMany.mockResolvedValue([
        adminListRecord('a', '2026-09-21T00:00:00Z'),
      ]);

      const result = await service.getAdminReviews({
        status: ReviewStatus.PENDING,
      });

      expect(
        result.data.reviews.map(({ id, targetType }) => [id, targetType]),
      ).toEqual([
        ['d', 'ORGANIZATION'],
        ['a', 'PLATFORM'],
        ['b', 'USER'],
        ['c', 'TASK'],
      ]);
      expect(prisma.taskReview.findMany).toHaveBeenCalledWith({
        where: { status: ReviewStatus.PENDING, deletedAt: null },
        orderBy: listOrderBy,
        take: 20,
        select: {
          ...reviewSelect,
          taskId: true,
          hostId: true,
          ...adminAuthorSelect,
          task: { select: { id: true, title: true, imageUrl: true } },
        },
      });
    });
  });

  describe('getAdminReviewsByUserId', () => {
    const authoredByUser = { authorUserId: targetUserId, deletedAt: null };
    const authoredByOrAboutUser = {
      AND: { OR: [{ authorUserId: targetUserId }, { targetUserId }] },
      deletedAt: null,
    };

    beforeEach(() => {
      adminUserService.assertAdminUserExists.mockResolvedValue(undefined);

      for (const delegate of [
        prisma.userReview,
        prisma.organizationReview,
        prisma.taskReview,
        prisma.systemReview,
      ]) {
        delegate.findMany.mockResolvedValue([]);
        delegate.count.mockResolvedValue(1);
      }
    });

    it('should list and count what the user wrote in every table plus the reviews about them', async () => {
      const result = await service.getAdminReviewsByUserId(targetUserId, {});

      expect(adminUserService.assertAdminUserExists).toHaveBeenCalledWith(
        targetUserId,
      );

      for (const [delegate, where] of [
        [prisma.userReview, authoredByOrAboutUser],
        [prisma.organizationReview, authoredByUser],
        [prisma.taskReview, authoredByUser],
        [prisma.systemReview, authoredByUser],
      ] as const) {
        expect(delegate.count).toHaveBeenCalledWith({ where });
        expect(delegate.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ where }),
        );
      }

      expect(result.pagination.total).toBe(4);
    });

    it('should keep the user filter next to the type and the search', async () => {
      const search = {
        contains: 'john',
        mode: Prisma.QueryMode.insensitive,
      };

      await service.getAdminReviewsByUserId(targetUserId, {
        type: AdminReviewTypeV1.USER,
        search: 'john',
      });

      expect(prisma.userReview.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            ...authoredByOrAboutUser,
            OR: [
              { comment: search },
              { authorUser: { name: search } },
              { authorOrganization: { name: search } },
            ],
          },
        }),
      );
      expect(prisma.systemReview.count).not.toHaveBeenCalled();
    });

    it('should read nothing and pass the 404 on for a missing or deleted user', async () => {
      const failure = new Error('user not found');
      adminUserService.assertAdminUserExists.mockRejectedValue(failure);

      await expect(
        service.getAdminReviewsByUserId(targetUserId, {}),
      ).rejects.toBe(failure);
      expect(prisma.userReview.count).not.toHaveBeenCalled();
    });
  });

  describe('getAdminReviews filters', () => {
    const delegates = (): Array<Record<string, jest.Mock>> => [
      prisma.userReview,
      prisma.organizationReview,
      prisma.taskReview,
      prisma.systemReview,
    ];
    const whereOf = (delegate: Record<string, jest.Mock>): unknown =>
      (delegate.findMany.mock.calls[0] as [{ where: unknown }])[0].where;
    const searchFilter = {
      contains: 'john',
      mode: Prisma.QueryMode.insensitive,
    };
    const searchConditions = [
      { comment: searchFilter },
      { authorUser: { name: searchFilter } },
      { authorOrganization: { name: searchFilter } },
    ];
    const startFrom = new Date('2026-12-01T00:00:00.000Z');
    const finishTo = new Date('2026-12-31T23:59:59.999Z');

    beforeEach(() => {
      for (const delegate of delegates()) {
        delegate.findMany.mockResolvedValue([]);
        delegate.count.mockResolvedValue(1);
      }
    });

    it('should count every table with the very same filter it lists with', async () => {
      await service.getAdminReviews({ rating: 4, startFrom, search: 'john' });

      for (const delegate of delegates()) {
        expect(delegate.count).toHaveBeenCalledWith({
          where: whereOf(delegate),
        });
      }
    });

    it('should add no rating, date or search condition when none is given', async () => {
      await service.getAdminReviews({});

      for (const delegate of delegates()) {
        expect(whereOf(delegate)).toEqual({ deletedAt: null });
      }
    });

    it('should filter every table by the exact rating', async () => {
      await service.getAdminReviews({ rating: 4 });

      for (const delegate of delegates()) {
        expect(whereOf(delegate)).toEqual({ rating: 4, deletedAt: null });
      }
    });

    it('should bound only the start when only startFrom is given', async () => {
      await service.getAdminReviews({ startFrom });

      for (const delegate of delegates()) {
        expect(whereOf(delegate)).toEqual({
          createdAt: { gte: startFrom, lte: undefined },
          deletedAt: null,
        });
      }
    });

    it('should bound only the end when only finishTo is given', async () => {
      await service.getAdminReviews({ finishTo });

      for (const delegate of delegates()) {
        expect(whereOf(delegate)).toEqual({
          createdAt: { gte: undefined, lte: finishTo },
          deletedAt: null,
        });
      }
    });

    it('should bound both ends inclusively when both dates are given', async () => {
      await service.getAdminReviews({ startFrom, finishTo });

      for (const delegate of delegates()) {
        expect(whereOf(delegate)).toEqual({
          createdAt: { gte: startFrom, lte: finishTo },
          deletedAt: null,
        });
      }
    });

    it('should match the search against the comment, the author user name and the author organization name', async () => {
      await service.getAdminReviews({ search: 'john' });

      for (const delegate of delegates()) {
        expect(whereOf(delegate)).toEqual({
          OR: searchConditions,
          deletedAt: null,
        });
      }
    });

    it('should combine the search with the other filters as AND, keeping OR only inside the search', async () => {
      await service.getAdminReviews({
        status: ReviewStatus.APPROVED,
        rating: 5,
        startFrom,
        finishTo,
        search: 'john',
      });

      for (const delegate of delegates()) {
        expect(whereOf(delegate)).toEqual({
          status: ReviewStatus.APPROVED,
          rating: 5,
          createdAt: { gte: startFrom, lte: finishTo },
          OR: searchConditions,
          deletedAt: null,
        });
      }
    });

    it('should apply the filters together with target_id for user reviews', async () => {
      await service.getAdminReviews({
        type: AdminReviewTypeV1.USER,
        target_id: targetUserId,
        rating: 2,
        search: 'john',
      });

      expect(whereOf(prisma.userReview)).toEqual({
        targetUserId,
        rating: 2,
        OR: searchConditions,
        deletedAt: null,
      });
      expect(prisma.organizationReview.findMany).not.toHaveBeenCalled();
      expect(prisma.taskReview.findMany).not.toHaveBeenCalled();
      expect(prisma.systemReview.findMany).not.toHaveBeenCalled();
    });

    it('should apply the filters together with target_id for organization reviews', async () => {
      await service.getAdminReviews({
        type: AdminReviewTypeV1.ORGANIZATION,
        target_id: 'org-id',
        startFrom,
      });

      expect(whereOf(prisma.organizationReview)).toEqual({
        targetOrganizationId: 'org-id',
        createdAt: { gte: startFrom, lte: undefined },
        deletedAt: null,
      });
      expect(prisma.userReview.findMany).not.toHaveBeenCalled();
    });

    it('should apply the filters to platform reviews and still ignore target_id', async () => {
      await service.getAdminReviews({
        type: AdminReviewTypeV1.PLATFORM,
        target_id: targetUserId,
        rating: 1,
        search: 'john',
      });

      expect(whereOf(prisma.systemReview)).toEqual({
        rating: 1,
        OR: searchConditions,
        deletedAt: null,
      });
      expect(prisma.userReview.findMany).not.toHaveBeenCalled();
    });

    it('should keep target_id ignored without a type while the filters still apply', async () => {
      await service.getAdminReviews({ target_id: targetUserId, rating: 3 });

      for (const delegate of delegates()) {
        expect(whereOf(delegate)).toEqual({ rating: 3, deletedAt: null });
      }
    });

    it('should never let a filter drop the soft-delete condition', async () => {
      await service.getAdminReviews({
        rating: 5,
        startFrom,
        finishTo,
        search: 'john',
      });

      for (const delegate of delegates()) {
        expect(whereOf(delegate)).toHaveProperty('deletedAt', null);
      }
    });

    it('should still merge the filtered rows of all four tables newest first', async () => {
      prisma.userReview.findMany.mockResolvedValue([
        adminListRecord('old', '2026-12-02T00:00:00Z'),
      ]);
      prisma.systemReview.findMany.mockResolvedValue([
        adminListRecord('new', '2026-12-05T00:00:00Z'),
      ]);

      const result = await service.getAdminReviews({ rating: 5 });

      expect(result.data.reviews.map(({ id }) => id)).toEqual(['new', 'old']);
    });

    it.each([
      ['100%', '100\\%'],
      ['slow_site', 'slow\\_site'],
      ['a\\b', 'a\\\\b'],
      ['%_\\', '\\%\\_\\\\'],
    ])(
      'should escape the LIKE wildcards in %p so they match literally',
      async (search, escaped) => {
        await service.getAdminReviews({ search });

        const escapedFilter = {
          contains: escaped,
          mode: Prisma.QueryMode.insensitive,
        };

        for (const delegate of delegates()) {
          expect(whereOf(delegate)).toEqual({
            OR: [
              { comment: escapedFilter },
              { authorUser: { name: escapedFilter } },
              { authorOrganization: { name: escapedFilter } },
            ],
            deletedAt: null,
          });
        }
      },
    );

    it('should answer an empty list, not an error, when nothing matches', async () => {
      const result = await service.getAdminReviews({ search: 'nobody' });

      expect(result).toMatchObject({
        status: 'success',
        code: SuccessCode.REVIEWS_RETRIEVED,
        data: { reviews: [] },
      });
    });
  });

  describe('getAdminReviews pagination', () => {
    const mockTotals = (
      user: number,
      organization: number,
      task: number,
      platform: number,
    ): void => {
      prisma.userReview.count.mockResolvedValue(user);
      prisma.organizationReview.count.mockResolvedValue(organization);
      prisma.taskReview.count.mockResolvedValue(task);
      prisma.systemReview.count.mockResolvedValue(platform);
    };

    it('should page a single table in the database and count only it', async () => {
      prisma.userReview.count.mockResolvedValue(45);
      prisma.userReview.findMany.mockResolvedValue([]);

      const result = await service.getAdminReviews({
        type: AdminReviewTypeV1.USER,
        target_id: targetUserId,
        page: 3,
        limit: 10,
      });

      expect(prisma.userReview.count).toHaveBeenCalledWith({
        where: { targetUserId, deletedAt: null },
      });
      expect(prisma.userReview.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 20, take: 10 }),
      );
      expect(prisma.organizationReview.count).not.toHaveBeenCalled();
      expect(result.pagination).toEqual({
        total: 45,
        page: 3,
        limit: 10,
        totalPages: 5,
        hasNextPage: true,
        hasPreviousPage: true,
      });
    });

    it('should cut the page after merging all four tables', async () => {
      mockTotals(3, 1, 0, 1);
      prisma.userReview.findMany.mockResolvedValue([
        adminListRecord('u1', '2026-09-25T00:00:00Z'),
        adminListRecord('u2', '2026-09-23T00:00:00Z'),
        adminListRecord('u3', '2026-09-21T00:00:00Z'),
      ]);
      prisma.organizationReview.findMany.mockResolvedValue([
        adminListRecord('o1', '2026-09-24T00:00:00Z'),
      ]);
      prisma.taskReview.findMany.mockResolvedValue([]);
      prisma.systemReview.findMany.mockResolvedValue([
        adminListRecord('p1', '2026-09-22T00:00:00Z'),
      ]);

      const result = await service.getAdminReviews({ page: 2, limit: 2 });

      expect(result.data.reviews.map(({ id }) => id)).toEqual(['u2', 'p1']);
      expect(result.pagination).toEqual({
        total: 5,
        page: 2,
        limit: 2,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: true,
      });

      for (const delegate of [
        prisma.userReview,
        prisma.organizationReview,
        prisma.taskReview,
        prisma.systemReview,
      ]) {
        const [[query]] = delegate.findMany.mock.calls as [
          [{ skip?: number; take?: number }],
        ];

        expect(query.skip).toBeUndefined();
        expect(query.take).toBe(4);
      }
    });

    it('should answer an empty page past the end without reading rows', async () => {
      mockTotals(1, 1, 1, 1);

      const result = await service.getAdminReviews({ page: 2 });

      expect(result.data.reviews).toEqual([]);
      expect(result.pagination).toEqual({
        total: 4,
        page: 2,
        limit: 20,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: true,
      });
      expect(prisma.userReview.findMany).not.toHaveBeenCalled();
    });
  });

  describe('getAdminReview', () => {
    const mockAdminLists = (
      table:
        | 'userReview'
        | 'organizationReview'
        | 'taskReview'
        | 'systemReview'
        | null,
    ): void => {
      for (const delegate of [
        prisma.userReview,
        prisma.organizationReview,
        prisma.taskReview,
        prisma.systemReview,
      ]) {
        delegate.findMany.mockResolvedValue([]);
      }

      if (table) {
        prisma[table].findMany.mockResolvedValue([
          adminListRecord('review-id', '2026-09-24T10:00:00Z'),
        ]);
      }
    };

    it('should look the id up in all four tables and return the admin item', async () => {
      mockAdminLists('systemReview');

      const result = await service.getAdminReview('review-id');

      for (const delegate of [
        prisma.userReview,
        prisma.organizationReview,
        prisma.taskReview,
        prisma.systemReview,
      ]) {
        expect(delegate.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: 'review-id', deletedAt: null },
          }),
        );
      }

      expect(result).toMatchObject({
        status: 'success',
        code: SuccessCode.REVIEW_RETRIEVED,
        data: {
          id: 'review-id',
          targetType: 'PLATFORM',
          targetName: { id: null, name: 'Platform', avatar: null },
          author: { id: authorId, email: 'author@example.com' },
        },
      });
    });

    it('should answer an unknown id with 404 REVIEW_NOT_FOUND', async () => {
      mockAdminLists(null);

      await expect(service.getAdminReview('missing')).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        response: {
          code: ErrorCode.REVIEW_NOT_FOUND,
          message: '❌ Review not found',
        },
      });
    });
  });

  describe('updateReview', () => {
    it('should answer an unknown id with 404 REVIEW_NOT_FOUND', async () => {
      lookupAs('userReview');
      prisma.userReview.findFirst.mockResolvedValue(null);

      await expect(
        service.updateReview('missing', authorId, { rating: 2 }),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        response: {
          code: ErrorCode.REVIEW_NOT_FOUND,
          message: '❌ Review not found',
        },
      });
      expect(prisma.systemReview.findFirst).toHaveBeenCalledWith({
        where: { id: 'missing', deletedAt: null },
        select: { authorUserId: true },
      });
    });

    it('should reject a non-author with a codeless 403', async () => {
      lookupAs('organizationReview', 'someone-else');

      await expect(
        service.updateReview('review-id', authorId, { rating: 2 }),
      ).rejects.toMatchObject({
        status: HttpStatus.FORBIDDEN,
        response: {
          code: null,
          message: '❌ Only the author can edit their review',
        },
      });
      expect(prisma.organizationReview.update).not.toHaveBeenCalled();
    });

    it('should update rating and comment in the found table and reset status to PENDING', async () => {
      lookupAs('taskReview');
      prisma.taskReview.update.mockResolvedValue({
        id: 'review-id',
        authorType: ReviewAuthorType.HOST,
        authorUserId: authorId,
        authorOrganizationId: null,
        taskId: 't',
        hostId: 'h',
        rating: 2,
        comment: 'meh',
        updatedAt,
      });

      const result = await service.updateReview('review-id', authorId, {
        rating: 2,
        comment: 'meh',
      });

      expect(prisma.taskReview.update).toHaveBeenCalledWith({
        where: { id: 'review-id' },
        data: { rating: 2, comment: 'meh', status: ReviewStatus.PENDING },
        select: {
          id: true,
          authorType: true,
          authorUserId: true,
          authorOrganizationId: true,
          rating: true,
          comment: true,
          updatedAt: true,
          taskId: true,
          hostId: true,
        },
      });
      expect(result).toEqual({
        status: 'success',
        code: SuccessCode.REVIEW_UPDATED,
        data: {
          id: 'review-id',
          authorType: ReviewAuthorType.HOST,
          authorUserId: authorId,
          authorOrganizationId: null,
          targetType: 'TASK',
          taskId: 't',
          hostId: 'h',
          rating: 2,
          comment: 'meh',
          updatedAt,
        },
      });
    });
  });

  describe('deleteReview', () => {
    it.each([SiteRole.USER, SiteRole.SUPPORT])(
      'should reject %s who is not the author with a codeless 403',
      async (role) => {
        lookupAs('userReview', 'someone-else');

        await expect(
          service.deleteReview('review-id', authorId, role),
        ).rejects.toMatchObject({
          status: HttpStatus.FORBIDDEN,
          response: {
            code: null,
            message: '❌ You do not have permission to delete this review',
          },
        });
        expect(prisma.userReview.delete).not.toHaveBeenCalled();
      },
    );

    it.each([SiteRole.ADMIN, SiteRole.MODERATOR])(
      'should let a site %s hard delete someone else review',
      async (role) => {
        lookupAs('systemReview', 'someone-else');

        const result = await service.deleteReview('review-id', authorId, role);

        expect(prisma.systemReview.delete).toHaveBeenCalledWith({
          where: { id: 'review-id' },
          select: { id: true },
        });
        expect(result).toEqual({
          status: 'success',
          code: SuccessCode.REVIEW_DELETED,
        });
      },
    );

    it('should let the author delete their own review', async () => {
      lookupAs('organizationReview');

      await service.deleteReview('review-id', authorId, SiteRole.USER);

      expect(prisma.organizationReview.delete).toHaveBeenCalled();
    });

    it('should answer an unknown id with 404', async () => {
      lookupAs('userReview');
      prisma.userReview.findFirst.mockResolvedValue(null);

      await expect(
        service.deleteReview('missing', authorId, SiteRole.ADMIN),
      ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
    });
  });

  describe('moderateReview', () => {
    it('should answer an unknown id with 404 and notify nobody', async () => {
      lookupAs('userReview');
      prisma.userReview.findFirst.mockResolvedValue(null);

      await expect(
        service.moderateReview('missing', { status: ReviewStatus.APPROVED }),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        response: { code: ErrorCode.REVIEW_NOT_FOUND },
      });
      expect(notificationService.createNotification).not.toHaveBeenCalled();
    });

    it('should notify the author and the target user on APPROVED', async () => {
      lookupAs('userReview');
      prisma.userReview.update.mockResolvedValue({
        ...reviewRecord,
        status: ReviewStatus.APPROVED,
        targetUserId,
        targetUser: { name: 'Target' },
      });

      const result = await service.moderateReview('review-id', {
        status: ReviewStatus.APPROVED,
      });

      expect(prisma.userReview.update).toHaveBeenCalledWith({
        where: { id: 'review-id' },
        data: { status: ReviewStatus.APPROVED },
        select: {
          ...reviewSelect,
          targetUserId: true,
          targetUser: { select: { name: true } },
        },
      });
      expect(notificationService.createNotification.mock.calls).toEqual([
        [
          {
            userId: authorId,
            type: NotificationType.REVIEW_APPROVED,
            relatedId: 'review-id',
            entityType: EntityType.REVIEW,
            params: { targetName: 'Target' },
          },
        ],
        [
          {
            userId: targetUserId,
            type: NotificationType.REVIEW_RECEIVED,
            relatedId: 'review-id',
            entityType: EntityType.REVIEW,
            params: { targetName: 'you' },
          },
        ],
      ]);
      expect(result).toEqual({
        status: 'success',
        code: SuccessCode.REVIEW_MODERATED,
        data: {
          ...reviewRecord,
          status: ReviewStatus.APPROVED,
          targetType: 'USER',
          targetUserId,
        },
      });
      expect(result.data).not.toHaveProperty('targetUser');
    });

    it('should notify every active admin and moderator of the target organization on APPROVED', async () => {
      lookupAs('organizationReview');
      prisma.organizationReview.update.mockResolvedValue({
        ...reviewRecord,
        targetOrganizationId: 'org-id',
        targetOrganization: {
          name: 'Org',
          members: [{ userId: 'admin-id' }, { userId: 'moderator-id' }],
        },
      });

      await service.moderateReview('review-id', {
        status: ReviewStatus.APPROVED,
      });

      expect(prisma.organizationReview.update).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            targetOrganization: {
              select: {
                name: true,
                members: {
                  where: {
                    role: {
                      in: [OrganizationRole.ADMIN, OrganizationRole.MODERATOR],
                    },
                    status: MembershipStatus.ACTIVE,
                    deletedAt: null,
                  },
                  select: { userId: true },
                },
              },
            },
          }),
        }),
      );
      expect(
        notificationService.createNotification.mock.calls.map(
          ([{ userId, type, params }]) => [userId, type, params],
        ),
      ).toEqual([
        [authorId, NotificationType.REVIEW_APPROVED, { targetName: 'Org' }],
        ['admin-id', NotificationType.REVIEW_RECEIVED, { targetName: 'Org' }],
        [
          'moderator-id',
          NotificationType.REVIEW_RECEIVED,
          { targetName: 'Org' },
        ],
      ]);
    });

    it('should notify only the author on REJECTED', async () => {
      lookupAs('userReview');
      prisma.userReview.update.mockResolvedValue({
        ...reviewRecord,
        targetUserId,
        targetUser: { name: 'Target' },
      });

      await service.moderateReview('review-id', {
        status: ReviewStatus.REJECTED,
      });

      expect(notificationService.createNotification).toHaveBeenCalledTimes(1);
      expect(notificationService.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: authorId,
          type: NotificationType.REVIEW_REJECTED,
        }),
      );
    });

    it('should name the target Platform for a system review and skip a missing author', async () => {
      lookupAs('systemReview', null);
      prisma.systemReview.update.mockResolvedValue({
        ...reviewRecord,
        authorUserId: null,
      });

      await service.moderateReview('review-id', {
        status: ReviewStatus.APPROVED,
      });

      expect(notificationService.createNotification).not.toHaveBeenCalled();
    });

    it('should name the target Platform for a task review', async () => {
      lookupAs('taskReview');
      prisma.taskReview.update.mockResolvedValue({
        ...reviewRecord,
        taskId: 't',
        hostId: 'h',
      });

      await service.moderateReview('review-id', {
        status: ReviewStatus.APPROVED,
      });

      expect(notificationService.createNotification).toHaveBeenCalledTimes(1);
      expect(notificationService.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({ params: { targetName: 'Platform' } }),
      );
    });
  });
});
