import { Prisma, SiteRole, UserStatus } from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { SuccessCode } from '@shared/constants/api-codes';
import { AdminUserSortFieldV1 } from 'src/user/interfaces/user';
import { UserMapperV1 } from 'src/user/mappers/v1/user.mapper';
import { AdminUserServiceV1 } from 'src/user/services/v1/admin-user.service';

describe('AdminUserServiceV1', () => {
  const prisma = {
    user: {
      count: jest.fn(),
      findMany: jest.fn(),
    },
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
});
