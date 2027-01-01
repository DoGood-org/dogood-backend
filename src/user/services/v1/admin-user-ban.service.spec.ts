import { HttpStatus } from '@nestjs/common';
import { BlockType, Prisma, SiteRole, UserStatus } from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { ErrorCode, SuccessCode } from '@shared/constants/api-codes';
import { UserMapperV1 } from 'src/user/mappers/v1/user.mapper';
import { AdminUserBanServiceV1 } from 'src/user/services/v1/admin-user-ban.service';
import { AdminUserServiceV1 } from 'src/user/services/v1/admin-user.service';

describe('AdminUserBanServiceV1', () => {
  const prisma = {
    user: { findFirst: jest.fn(), update: jest.fn() },
    userBan: { deleteMany: jest.fn(), create: jest.fn() },
    userBanHistory: {
      create: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
      findMany: jest.fn(),
    },
    refreshToken: { updateMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const adminUserService = { assertAdminUserExists: jest.fn() };
  const service = new AdminUserBanServiceV1(
    prisma as unknown as PrismaService,
    new UserMapperV1(),
    adminUserService as unknown as AdminUserServiceV1,
  );

  const now = new Date('2027-01-01T12:00:00.000Z');
  const admin = { id: 'admin-1', role: SiteRole.ADMIN };
  const moderator = { id: 'moderator-1', role: SiteRole.MODERATOR };
  const permanentBan = { banType: BlockType.PERMANENT, reason: 'Spam' };
  const userRow = {
    id: 'user-1',
    name: 'Ann',
    email: 'ann@mail.com',
    role: SiteRole.USER,
    status: UserStatus.BANNED,
    createdAt: new Date('2026-11-01T10:00:00.000Z'),
    userProfile: { avatar: 'https://cdn/ann.png' },
  };
  const userResult = {
    id: 'user-1',
    name: 'Ann',
    email: 'ann@mail.com',
    role: SiteRole.USER,
    status: UserStatus.BANNED,
    avatar: 'https://cdn/ann.png',
    createdAt: userRow.createdAt,
  };
  const banRow = {
    id: 'ban-1',
    banType: BlockType.PERMANENT,
    banReason: 'Spam',
    banExpiresAt: null,
    createdAt: now,
    unbannedAt: null,
    bannedBy: { id: 'admin-1', name: 'Admin' },
    unbannedBy: null,
  };
  const banResult = {
    id: 'ban-1',
    banType: BlockType.PERMANENT,
    banReason: 'Spam',
    banExpiresAt: null,
    bannedAt: now,
    bannedBy: { id: 'admin-1', name: 'Admin' },
    unbannedAt: null,
    unbannedBy: null,
  };

  const createPrismaError = (
    code: string,
  ): Prisma.PrismaClientKnownRequestError =>
    new Prisma.PrismaClientKnownRequestError('failed', {
      code,
      clientVersion: 'test',
    });

  beforeAll(() => {
    jest.useFakeTimers({ now });
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.user.findFirst.mockResolvedValue({ role: SiteRole.USER });
    prisma.userBan.deleteMany.mockReturnValue('delete-ban');
    prisma.user.update.mockReturnValue('update-user');
    prisma.userBan.create.mockReturnValue('create-ban');
    prisma.userBanHistory.create.mockReturnValue('create-history');
    prisma.userBanHistory.updateMany.mockReturnValue('update-history');
    prisma.refreshToken.updateMany.mockReturnValue('revoke-tokens');
  });

  describe('banAdminUser', () => {
    beforeEach(() => {
      prisma.$transaction.mockResolvedValue([
        userRow,
        { count: 0 },
        { id: 'user-ban-1' },
        banRow,
        { count: 1 },
      ]);
    });

    it('should ban, record the history and revoke the sessions in one transaction', async () => {
      await expect(
        service.banAdminUser('user-1', admin, permanentBan),
      ).resolves.toEqual({
        status: 'success',
        code: SuccessCode.USER_BANNED,
        data: { user: userResult, ban: banResult },
      });

      const data = {
        userId: 'user-1',
        banType: BlockType.PERMANENT,
        banReason: 'Spam',
        banExpiresAt: null,
        bannedById: 'admin-1',
        createdAt: now,
      };

      expect(prisma.$transaction).toHaveBeenCalledWith([
        'update-user',
        'delete-ban',
        'create-ban',
        'create-history',
        'revoke-tokens',
      ]);
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-1', deletedAt: null, role: undefined },
          data: { status: UserStatus.BANNED },
        }),
      );
      expect(prisma.userBan.create).toHaveBeenCalledWith({
        data,
        select: { id: true },
      });
      expect(prisma.userBanHistory.create).toHaveBeenCalledWith(
        expect.objectContaining({ data }),
      );
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', revokedAt: null },
        data: { revokedAt: now },
      });
    });

    it('should clear only a temporary ban that has already run out', async () => {
      await service.banAdminUser('user-1', admin, permanentBan);

      expect(prisma.userBan.deleteMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
          banType: { not: BlockType.PERMANENT },
          banExpiresAt: { lt: now },
        },
      });
    });

    it.each([
      [BlockType.THREE_DAYS, undefined, new Date('2027-01-04T12:00:00.000Z')],
      [BlockType.ONE_WEEK, undefined, new Date('2027-01-08T12:00:00.000Z')],
      [BlockType.ONE_MONTH, undefined, new Date('2027-01-31T12:00:00.000Z')],
      [BlockType.PERMANENT, undefined, null],
      [
        BlockType.CUSTOM,
        new Date('2027-05-05T00:00:00.000Z'),
        new Date('2027-05-05T00:00:00.000Z'),
      ],
    ])(
      'should set the end of a %s ban',
      async (banType, expiresAt, banExpiresAt) => {
        await service.banAdminUser('user-1', admin, {
          banType,
          reason: 'Spam',
          expiresAt,
        });

        const [[{ data }]] = prisma.userBan.create.mock.calls as [
          [{ data: { banExpiresAt: Date | null } }],
        ];

        expect(data.banExpiresAt).toEqual(banExpiresAt);
      },
    );

    it('should refuse the own account with 403 before any query', async () => {
      await expect(
        service.banAdminUser('admin-1', admin, permanentBan),
      ).rejects.toMatchObject({
        status: HttpStatus.FORBIDDEN,
        response: { code: ErrorCode.FORBIDDEN },
      });
      expect(prisma.user.findFirst).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it.each([SiteRole.USER, SiteRole.SUPPORT])(
      'should let a moderator ban %s, with the role checked in the update too',
      async (role) => {
        prisma.user.findFirst.mockResolvedValue({ role });

        await service.banAdminUser('user-1', moderator, permanentBan);

        expect(prisma.user.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: {
              id: 'user-1',
              deletedAt: null,
              role: { in: [SiteRole.USER, SiteRole.SUPPORT] },
            },
          }),
        );
      },
    );

    it.each([SiteRole.ADMIN, SiteRole.MODERATOR])(
      'should refuse a moderator banning %s with 403',
      async (role) => {
        prisma.user.findFirst.mockResolvedValue({ role });

        await expect(
          service.banAdminUser('user-1', moderator, permanentBan),
        ).rejects.toMatchObject({
          status: HttpStatus.FORBIDDEN,
          response: { code: ErrorCode.FORBIDDEN },
        });
        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );

    it('should answer 404 for a missing or deleted user', async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.banAdminUser('user-1', admin, permanentBan),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        response: { code: ErrorCode.USER_NOT_FOUND },
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it.each([
      ['P2002', HttpStatus.CONFLICT, ErrorCode.USER_ALREADY_BANNED],
      ['P2025', HttpStatus.NOT_FOUND, ErrorCode.USER_NOT_FOUND],
    ])('should answer %s with %d', async (prismaCode, status, code) => {
      prisma.$transaction.mockRejectedValue(createPrismaError(prismaCode));

      await expect(
        service.banAdminUser('user-1', admin, permanentBan),
      ).rejects.toMatchObject({ status, response: { code } });
    });

    it('should propagate any other failure', async () => {
      const failure = new Error('db down');
      prisma.$transaction.mockRejectedValue(failure);

      await expect(
        service.banAdminUser('user-1', admin, permanentBan),
      ).rejects.toBe(failure);
    });
  });

  describe('unbanAdminUser', () => {
    beforeEach(() => {
      prisma.$transaction.mockResolvedValue([
        { ...userRow, status: UserStatus.ACTIVE },
        { count: 1 },
        { count: 1 },
      ]);
    });

    it('should lift the ban and close only the history row still in force', async () => {
      await expect(service.unbanAdminUser('user-1', admin)).resolves.toEqual({
        status: 'success',
        code: SuccessCode.USER_UNBANNED,
        data: { user: { ...userResult, status: UserStatus.ACTIVE } },
      });
      expect(prisma.$transaction).toHaveBeenCalledWith([
        'update-user',
        'delete-ban',
        'update-history',
      ]);
      expect(prisma.userBan.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
      });
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'user-1',
            deletedAt: null,
            status: UserStatus.BANNED,
            role: undefined,
          },
          data: { status: UserStatus.ACTIVE },
        }),
      );
      expect(prisma.userBanHistory.updateMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
          unbannedAt: null,
          OR: [{ banExpiresAt: null }, { banExpiresAt: { gte: now } }],
        },
        data: { unbannedAt: now, unbannedById: 'admin-1' },
      });
    });

    it.each([SiteRole.ADMIN, SiteRole.MODERATOR])(
      'should refuse a moderator unbanning %s with 403',
      async (role) => {
        prisma.user.findFirst.mockResolvedValue({ role });

        await expect(
          service.unbanAdminUser('user-1', moderator),
        ).rejects.toMatchObject({
          status: HttpStatus.FORBIDDEN,
          response: { code: ErrorCode.FORBIDDEN },
        });
        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );

    it('should answer 404 for a missing or deleted user', async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.unbanAdminUser('user-1', admin),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        response: { code: ErrorCode.USER_NOT_FOUND },
      });
    });

    it('should answer 409 when the user is not banned', async () => {
      prisma.$transaction.mockRejectedValue(createPrismaError('P2025'));

      await expect(
        service.unbanAdminUser('user-1', admin),
      ).rejects.toMatchObject({
        status: HttpStatus.CONFLICT,
        response: { code: ErrorCode.USER_NOT_BANNED },
      });
    });

    it('should propagate any other failure', async () => {
      const failure = new Error('db down');
      prisma.$transaction.mockRejectedValue(failure);

      await expect(service.unbanAdminUser('user-1', admin)).rejects.toBe(
        failure,
      );
    });
  });

  describe('getAdminUserBans', () => {
    it('should return a page of the history, newest first', async () => {
      prisma.$transaction.mockResolvedValue([3, [banRow]]);

      await expect(
        service.getAdminUserBans('user-1', { page: 2, limit: 1 }),
      ).resolves.toEqual({
        status: 'success',
        code: SuccessCode.USER_BANS_RETRIEVED,
        data: { bans: [banResult] },
        pagination: {
          total: 3,
          page: 2,
          limit: 1,
          totalPages: 3,
          hasNextPage: true,
          hasPreviousPage: true,
        },
      });
      expect(prisma.userBanHistory.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1' },
          orderBy: [
            { createdAt: Prisma.SortOrder.desc },
            { id: Prisma.SortOrder.asc },
          ],
          skip: 1,
          take: 1,
        }),
      );
    });

    it('should answer 404 for a missing user without reading the history', async () => {
      const notFound = new Error('not found');
      adminUserService.assertAdminUserExists.mockRejectedValue(notFound);

      await expect(service.getAdminUserBans('user-1', {})).rejects.toBe(
        notFound,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });
});
