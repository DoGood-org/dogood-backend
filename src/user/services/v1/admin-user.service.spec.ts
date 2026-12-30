import { HttpStatus } from '@nestjs/common';
import { Prisma, SiteRole, UserStatus } from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { ErrorCode, SuccessCode } from '@shared/constants/api-codes';
import { AdminUserSortFieldV1 } from 'src/user/interfaces/user';
import { UserMapperV1 } from 'src/user/mappers/v1/user.mapper';
import { AdminUserServiceV1 } from 'src/user/services/v1/admin-user.service';

describe('AdminUserServiceV1', () => {
  const prisma = {
    user: {
      count: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    task: { updateMany: jest.fn() },
    refreshToken: { updateMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const service = new AdminUserServiceV1(
    prisma as unknown as PrismaService,
    new UserMapperV1(),
  );
  const createdAt = new Date('2026-11-01T10:00:00.000Z');

  const mockPage = (total: number, rows: unknown[]): void => {
    prisma.user.count.mockReturnValue('count-query');
    prisma.user.findMany.mockReturnValue('find-query');
    prisma.$transaction.mockResolvedValue([total, rows]);
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getAdminUsers', () => {
    it('should run count and the page query in one transaction with defaults', async () => {
      mockPage(0, []);

      const result = await service.getAdminUsers({});
      const where = {
        deletedAt: null,
        name: undefined,
        email: undefined,
        role: undefined,
        status: undefined,
        createdAt: { gte: undefined, lte: undefined },
      };

      expect(prisma.$transaction).toHaveBeenCalledWith([
        'count-query',
        'find-query',
      ]);
      expect(prisma.user.count).toHaveBeenCalledWith({ where });
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where,
        orderBy: [
          { createdAt: Prisma.SortOrder.desc },
          { id: Prisma.SortOrder.asc },
        ],
        skip: 0,
        take: 20,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          createdAt: true,
          userProfile: { select: { avatar: true } },
        },
      });
      expect(result).toEqual({
        status: 'success',
        code: SuccessCode.USER_DATA_RETRIEVED,
        data: { users: [] },
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      });
    });

    it('should pass every filter, sort and page to both queries', async () => {
      const registeredFrom = new Date('2026-01-01T00:00:00.000Z');
      const registeredTo = new Date('2026-02-01T00:00:00.000Z');
      const where = {
        deletedAt: null,
        name: { contains: 'ann', mode: Prisma.QueryMode.insensitive },
        email: { contains: '@mail', mode: Prisma.QueryMode.insensitive },
        role: SiteRole.ADMIN,
        status: UserStatus.BANNED,
        createdAt: { gte: registeredFrom, lte: registeredTo },
      };
      mockPage(0, []);

      await service.getAdminUsers({
        name: 'ann',
        email: '@mail',
        role: SiteRole.ADMIN,
        status: UserStatus.BANNED,
        registeredFrom,
        registeredTo,
        sort: AdminUserSortFieldV1.NAME,
        sortDirection: Prisma.SortOrder.asc,
        page: 3,
        limit: 5,
      });

      expect(prisma.user.count).toHaveBeenCalledWith({ where });
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where,
          orderBy: [
            { name: Prisma.SortOrder.asc },
            { id: Prisma.SortOrder.asc },
          ],
          skip: 10,
          take: 5,
        }),
      );
    });

    it('should filter by status alone', async () => {
      const where = {
        deletedAt: null,
        name: undefined,
        email: undefined,
        role: undefined,
        status: UserStatus.ACTIVE,
        createdAt: { gte: undefined, lte: undefined },
      };
      mockPage(0, []);

      await service.getAdminUsers({ status: UserStatus.ACTIVE });

      expect(prisma.user.count).toHaveBeenCalledWith({ where });
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where,
        orderBy: [
          { createdAt: Prisma.SortOrder.desc },
          { id: Prisma.SortOrder.asc },
        ],
        skip: 0,
        take: 20,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          createdAt: true,
          userProfile: { select: { avatar: true } },
        },
      });
    });

    it('should map rows and build pagination for a middle page', async () => {
      mockPage(45, [
        {
          id: 'u1',
          name: 'Ann',
          email: 'ann@mail.com',
          role: SiteRole.USER,
          status: UserStatus.ACTIVE,
          createdAt,
          userProfile: { avatar: 'https://img/ann.png' },
        },
        {
          id: 'u2',
          name: 'Bob',
          email: 'bob@mail.com',
          role: SiteRole.ADMIN,
          status: UserStatus.BANNED,
          createdAt,
          userProfile: null,
        },
      ]);

      const result = await service.getAdminUsers({ page: 2 });

      expect(result.data.users).toEqual([
        {
          id: 'u1',
          name: 'Ann',
          email: 'ann@mail.com',
          role: SiteRole.USER,
          status: UserStatus.ACTIVE,
          avatar: 'https://img/ann.png',
          createdAt,
        },
        {
          id: 'u2',
          name: 'Bob',
          email: 'bob@mail.com',
          role: SiteRole.ADMIN,
          status: UserStatus.BANNED,
          avatar: null,
          createdAt,
        },
      ]);
      expect(result.pagination).toEqual({
        total: 45,
        page: 2,
        limit: 20,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: true,
      });
    });

    it('should report no next page on the last page', async () => {
      mockPage(45, []);

      const result = await service.getAdminUsers({ page: 3 });

      expect(result.pagination).toEqual({
        total: 45,
        page: 3,
        limit: 20,
        totalPages: 3,
        hasNextPage: false,
        hasPreviousPage: true,
      });
    });
  });

  describe('assertAdminUserExists', () => {
    it('should pass for a live user', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'user-1' });

      await expect(
        service.assertAdminUserExists('user-1'),
      ).resolves.toBeUndefined();
      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: { id: 'user-1', deletedAt: null },
        select: { id: true },
      });
    });

    it('should answer 404 for a missing or deleted user', async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.assertAdminUserExists('user-1'),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        response: { code: ErrorCode.USER_NOT_FOUND },
      });
    });
  });

  describe('updateAdminUserRole', () => {
    it.each(Object.values(SiteRole))(
      'should set the role %s of another live user and return the user',
      async (role) => {
        prisma.user.update.mockResolvedValue({
          id: 'user-1',
          name: 'Ann',
          email: 'ann@mail.com',
          role,
          status: UserStatus.ACTIVE,
          createdAt,
          userProfile: null,
        });

        await expect(
          service.updateAdminUserRole('user-1', 'admin-1', { role }),
        ).resolves.toEqual({
          status: 'success',
          code: SuccessCode.USER_ROLE_UPDATED,
          data: {
            user: {
              id: 'user-1',
              name: 'Ann',
              email: 'ann@mail.com',
              role,
              status: UserStatus.ACTIVE,
              avatar: null,
              createdAt,
            },
          },
        });
        expect(prisma.user.update).toHaveBeenCalledWith({
          where: { id: 'user-1', deletedAt: null },
          data: { role },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            status: true,
            createdAt: true,
            userProfile: { select: { avatar: true } },
          },
        });
      },
    );

    it('should refuse to change the own role with 403 before any query', async () => {
      await expect(
        service.updateAdminUserRole('admin-1', 'admin-1', {
          role: SiteRole.USER,
        }),
      ).rejects.toMatchObject({
        status: HttpStatus.FORBIDDEN,
        response: { code: ErrorCode.FORBIDDEN },
      });
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('should answer 404 for a missing or deleted user', async () => {
      prisma.user.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('not found', {
          code: 'P2025',
          clientVersion: 'test',
        }),
      );

      await expect(
        service.updateAdminUserRole('user-1', 'admin-1', {
          role: SiteRole.ADMIN,
        }),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        response: { code: ErrorCode.USER_NOT_FOUND },
      });
    });

    it('should propagate any other failure', async () => {
      const failure = new Error('db down');
      prisma.user.update.mockRejectedValue(failure);

      await expect(
        service.updateAdminUserRole('user-1', 'admin-1', {
          role: SiteRole.ADMIN,
        }),
      ).rejects.toBe(failure);
    });
  });

  describe('deleteAdminUser', () => {
    const admin = { id: 'admin-1', role: SiteRole.ADMIN };
    const moderator = { id: 'moderator-1', role: SiteRole.MODERATOR };

    beforeEach(() => {
      prisma.user.update.mockReturnValue('user-query');
      prisma.task.updateMany.mockReturnValue('task-query');
      prisma.refreshToken.updateMany.mockReturnValue('token-query');
      prisma.$transaction.mockResolvedValue([]);
    });

    it('should soft-delete the user and hosted tasks and revoke the sessions in one transaction', async () => {
      await expect(service.deleteAdminUser('user-1', admin)).resolves.toEqual({
        status: 'success',
        code: SuccessCode.USER_DELETED,
      });

      const [[{ data }]] = prisma.user.update.mock.calls as [
        [{ data: { deletedAt: Date } }],
      ];
      const { deletedAt } = data;

      expect(deletedAt).toBeInstanceOf(Date);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1', deletedAt: null, role: undefined },
        data: { deletedAt },
        select: { id: true },
      });
      expect(prisma.task.updateMany).toHaveBeenCalledWith({
        where: { host: { userId: 'user-1' }, deletedAt: null },
        data: { deletedAt },
      });
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', revokedAt: null },
        data: { revokedAt: deletedAt },
      });
      expect(prisma.$transaction).toHaveBeenCalledWith([
        'user-query',
        'task-query',
        'token-query',
      ]);
    });

    it.each([SiteRole.USER, SiteRole.SUPPORT])(
      'should let a moderator delete %s, with the role checked in the update too',
      async (role) => {
        prisma.user.findFirst.mockResolvedValue({ role });

        await expect(
          service.deleteAdminUser('user-1', moderator),
        ).resolves.toEqual({
          status: 'success',
          code: SuccessCode.USER_DELETED,
        });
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
      'should refuse a moderator deleting %s with 403',
      async (role) => {
        prisma.user.findFirst.mockResolvedValue({ role });

        await expect(
          service.deleteAdminUser('user-1', moderator),
        ).rejects.toMatchObject({
          status: HttpStatus.FORBIDDEN,
          response: { code: ErrorCode.FORBIDDEN },
        });
        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );

    it('should answer a moderator with 404 for a missing user', async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.deleteAdminUser('user-1', moderator),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        response: { code: ErrorCode.USER_NOT_FOUND },
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('should refuse to delete the admin themselves with 403 before any query', async () => {
      await expect(
        service.deleteAdminUser('admin-1', admin),
      ).rejects.toMatchObject({
        status: HttpStatus.FORBIDDEN,
        response: { code: ErrorCode.FORBIDDEN },
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('should answer 404 for a missing or already deleted user', async () => {
      prisma.$transaction.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('not found', {
          code: 'P2025',
          clientVersion: 'test',
        }),
      );

      await expect(
        service.deleteAdminUser('user-1', admin),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        response: { code: ErrorCode.USER_NOT_FOUND },
      });
    });

    it('should propagate any other failure', async () => {
      const failure = new Error('db down');
      prisma.$transaction.mockRejectedValue(failure);

      await expect(service.deleteAdminUser('user-1', admin)).rejects.toBe(
        failure,
      );
    });
  });
});
