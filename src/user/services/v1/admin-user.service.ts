import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, SiteRole } from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { ErrorCode } from '@shared/constants/api-codes';
import { MODERATOR_MANAGEABLE_ROLES } from '@shared/constants/site-roles';
import { AuthUser } from '@shared/decorators/user.decorator';
import { V1ApiException } from '@shared/exceptions/v1-api.exception';
import {
  AdminUserResponseV1,
  AdminUserSortFieldV1,
  AdminUsersParamsV1,
  AdminUsersResponseV1,
  UpdateAdminUserDataV1,
  UserDeletedResponseV1,
} from 'src/user/interfaces/user';
import { UserMapperV1 } from 'src/user/mappers/v1/user.mapper';

@Injectable()
export class AdminUserServiceV1 {
  constructor(
    private readonly prisma: PrismaService,
    private readonly userMapper: UserMapperV1,
  ) {}

  // NOTE: not in legacy; added for the admin panel with the `admin/organizations` pagination shape.
  async getAdminUsers(
    params: AdminUsersParamsV1,
  ): Promise<AdminUsersResponseV1> {
    const {
      name,
      email,
      role,
      status,
      registeredFrom,
      registeredTo,
      sort = AdminUserSortFieldV1.CREATED_AT,
      sortDirection = Prisma.SortOrder.desc,
      page = 1,
      limit = 20,
    } = params;

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      name: name
        ? { contains: name, mode: Prisma.QueryMode.insensitive }
        : undefined,
      email: email
        ? { contains: email, mode: Prisma.QueryMode.insensitive }
        : undefined,
      role,
      status,
      createdAt: { gte: registeredFrom, lte: registeredTo },
    };

    const [total, users] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ [sort]: sortDirection }, { id: Prisma.SortOrder.asc }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          createdAt: true,
          userProfile: { select: { avatar: true } },
        },
      }),
    ]);

    return this.userMapper.toAdminUsersResponse(users, total, page, limit);
  }

  // NOTE: used by the `admin/users/:id/<items>` lists, which live in the modules that own the items.
  async assertAdminUserExists(id: string): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });

    if (!user) {
      throw new V1ApiException(
        HttpStatus.NOT_FOUND,
        'User not found',
        ErrorCode.USER_NOT_FOUND,
      );
    }
  }

  // NOTE: admins cannot change their own role, so an admin never locks themselves out by mistake. Sessions are kept:
  // the auth guards read the role from the DB on every request, so the new one applies at once.
  async updateAdminUserRole(
    id: string,
    adminId: string,
    data: UpdateAdminUserDataV1,
  ): Promise<AdminUserResponseV1> {
    const { role } = data;

    if (id === adminId) {
      throw new V1ApiException(
        HttpStatus.FORBIDDEN,
        'You cannot change your own role',
        ErrorCode.FORBIDDEN,
      );
    }

    try {
      const user = await this.prisma.user.update({
        where: { id, deletedAt: null },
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

      return this.userMapper.toUserRoleUpdatedResponse(user);
    } catch (error) {
      // NOTE: P2025 — no such user, or already deleted.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new V1ApiException(
          HttpStatus.NOT_FOUND,
          'User not found',
          ErrorCode.USER_NOT_FOUND,
        );
      }

      throw error;
    }
  }

  // NOTE: soft delete, unlike `DELETE /user/profile`. Hosted tasks go with the user (as there), and the refresh
  // tokens are revoked so every session ends; the row keeps its unique email, so the address stays taken.
  // Moderators delete regular users and support only; the role is in the `where` too, against a promotion in between.
  async deleteAdminUser(
    id: string,
    actor: AuthUser,
  ): Promise<UserDeletedResponseV1> {
    const { id: actorId, role: actorRole } = actor;

    if (id === actorId) {
      throw new V1ApiException(
        HttpStatus.FORBIDDEN,
        'You cannot delete your own account',
        ErrorCode.FORBIDDEN,
      );
    }

    const isAdmin = actorRole === SiteRole.ADMIN;

    if (!isAdmin) {
      await this.assertModeratorCanDeleteUser(id);
    }

    const now = new Date();

    try {
      await this.prisma.$transaction([
        this.prisma.user.update({
          where: {
            id,
            deletedAt: null,
            role: isAdmin ? undefined : { in: [...MODERATOR_MANAGEABLE_ROLES] },
          },
          data: { deletedAt: now },
          select: { id: true },
        }),
        this.prisma.task.updateMany({
          where: { host: { userId: id }, deletedAt: null },
          data: { deletedAt: now },
        }),
        this.prisma.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: now },
        }),
      ]);
    } catch (error) {
      // NOTE: P2025 — no such user, or already deleted; the whole transaction is rolled back.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new V1ApiException(
          HttpStatus.NOT_FOUND,
          'User not found',
          ErrorCode.USER_NOT_FOUND,
        );
      }

      throw error;
    }

    return this.userMapper.toUserDeletedResponse();
  }

  private async assertModeratorCanDeleteUser(id: string): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { role: true },
    });

    if (!user) {
      throw new V1ApiException(
        HttpStatus.NOT_FOUND,
        'User not found',
        ErrorCode.USER_NOT_FOUND,
      );
    }

    if (!MODERATOR_MANAGEABLE_ROLES.includes(user.role)) {
      throw new V1ApiException(
        HttpStatus.FORBIDDEN,
        'Only an admin can delete an admin or a moderator',
        ErrorCode.FORBIDDEN,
      );
    }
  }
}
