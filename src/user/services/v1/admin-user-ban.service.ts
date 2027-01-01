import { HttpStatus, Injectable } from '@nestjs/common';
import { BlockType, Prisma, SiteRole, UserStatus } from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import { ErrorCode } from '@shared/constants/api-codes';
import { MODERATOR_MANAGEABLE_ROLES } from '@shared/constants/site-roles';
import { AuthUser } from '@shared/decorators/user.decorator';
import { V1ApiException } from '@shared/exceptions/v1-api.exception';
import {
  AdminUserBannedResponseV1,
  AdminUserBansParamsV1,
  AdminUserBansResponseV1,
  AdminUserResponseV1,
  BanAdminUserDataV1,
} from 'src/user/interfaces/user';
import { UserMapperV1 } from 'src/user/mappers/v1/user.mapper';
import { AdminUserServiceV1 } from 'src/user/services/v1/admin-user.service';

const DAY_MS = 24 * 60 * 60 * 1000;

// NOTE: not in legacy, which only enforced bans. `UserBan` is the ban in force (one row per user, read by auth);
// `UserBanHistory` keeps every ban. A ban that ran out by itself stays there with `unbannedAt: null`.
@Injectable()
export class AdminUserBanServiceV1 {
  constructor(
    private readonly prisma: PrismaService,
    private readonly userMapper: UserMapperV1,
    private readonly adminUserService: AdminUserServiceV1,
  ) {}

  async banAdminUser(
    id: string,
    actor: AuthUser,
    data: BanAdminUserDataV1,
  ): Promise<AdminUserBannedResponseV1> {
    const { id: actorId, role: actorRole } = actor;
    const { banType, reason, expiresAt } = data;

    if (id === actorId) {
      throw new V1ApiException(
        HttpStatus.FORBIDDEN,
        'You cannot ban your own account',
        ErrorCode.FORBIDDEN,
      );
    }

    await this.assertUserBanManageable(id, actorRole);

    const now = new Date();
    const ban = {
      userId: id,
      banType,
      banReason: reason,
      banExpiresAt: this.getBanExpiresAt(banType, expiresAt ?? null, now),
      bannedById: actorId,
      createdAt: now,
    };

    try {
      // NOTE: the `User` row goes first here, in `unbanAdminUser` and in `AuthServiceV1.releaseExpiredBan`: it is the
      // lock that keeps them from deadlocking. A ban still in force fails the unique `UserBan.userId` and rolls back.
      const [user, , , userBan] = await this.prisma.$transaction([
        this.prisma.user.update({
          where: {
            id,
            deletedAt: null,
            role: this.getManageableRoleFilter(actorRole),
          },
          data: { status: UserStatus.BANNED },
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
        this.prisma.userBan.deleteMany({
          where: {
            userId: id,
            banType: { not: BlockType.PERMANENT },
            banExpiresAt: { lt: now },
          },
        }),
        this.prisma.userBan.create({ data: ban, select: { id: true } }),
        this.prisma.userBanHistory.create({
          data: ban,
          select: {
            id: true,
            banType: true,
            banReason: true,
            banExpiresAt: true,
            createdAt: true,
            unbannedAt: true,
            bannedBy: { select: { id: true, name: true } },
            unbannedBy: { select: { id: true, name: true } },
          },
        }),
        this.prisma.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: now },
        }),
      ]);

      return this.userMapper.toAdminUserBannedResponse(user, userBan);
    } catch (error) {
      if (this.isPrismaError(error, 'P2002')) {
        throw new V1ApiException(
          HttpStatus.CONFLICT,
          'User is already banned',
          ErrorCode.USER_ALREADY_BANNED,
        );
      }

      // NOTE: P2025 — the user was deleted or promoted after the check above.
      if (this.isPrismaError(error, 'P2025')) {
        throw this.createUserNotFoundException();
      }

      throw error;
    }
  }

  async unbanAdminUser(
    id: string,
    actor: AuthUser,
  ): Promise<AdminUserResponseV1> {
    const { id: actorId, role: actorRole } = actor;

    await this.assertUserBanManageable(id, actorRole);

    const now = new Date();

    try {
      const [user] = await this.prisma.$transaction([
        this.prisma.user.update({
          where: {
            id,
            deletedAt: null,
            status: UserStatus.BANNED,
            role: this.getManageableRoleFilter(actorRole),
          },
          data: { status: UserStatus.ACTIVE },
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
        this.prisma.userBan.deleteMany({ where: { userId: id } }),
        this.prisma.userBanHistory.updateMany({
          where: {
            userId: id,
            unbannedAt: null,
            OR: [{ banExpiresAt: null }, { banExpiresAt: { gte: now } }],
          },
          data: { unbannedAt: now, unbannedById: actorId },
        }),
      ]);

      return this.userMapper.toUserUnbannedResponse(user);
    } catch (error) {
      // NOTE: P2025 — the user exists (checked above) but is not banned.
      if (this.isPrismaError(error, 'P2025')) {
        throw new V1ApiException(
          HttpStatus.CONFLICT,
          'User is not banned',
          ErrorCode.USER_NOT_BANNED,
        );
      }

      throw error;
    }
  }

  async getAdminUserBans(
    id: string,
    params: AdminUserBansParamsV1,
  ): Promise<AdminUserBansResponseV1> {
    const { page = 1, limit = 20 } = params;

    await this.adminUserService.assertAdminUserExists(id);

    const where: Prisma.UserBanHistoryWhereInput = { userId: id };

    const [total, bans] = await this.prisma.$transaction([
      this.prisma.userBanHistory.count({ where }),
      this.prisma.userBanHistory.findMany({
        where,
        orderBy: [
          { createdAt: Prisma.SortOrder.desc },
          { id: Prisma.SortOrder.asc },
        ],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          banType: true,
          banReason: true,
          banExpiresAt: true,
          createdAt: true,
          unbannedAt: true,
          bannedBy: { select: { id: true, name: true } },
          unbannedBy: { select: { id: true, name: true } },
        },
      }),
    ]);

    return this.userMapper.toAdminUserBansResponse(bans, total, page, limit);
  }

  private getBanExpiresAt(
    banType: BlockType,
    expiresAt: Date | null,
    now: Date,
  ): Date | null {
    switch (banType) {
      case BlockType.THREE_DAYS:
        return new Date(now.getTime() + 3 * DAY_MS);
      case BlockType.ONE_WEEK:
        return new Date(now.getTime() + 7 * DAY_MS);
      case BlockType.ONE_MONTH:
        return new Date(now.getTime() + 30 * DAY_MS);
      case BlockType.CUSTOM:
        return expiresAt;
      case BlockType.PERMANENT:
        return null;
    }
  }

  // NOTE: the same rule as for deleting a user: moderators manage regular users and support only.
  // The role is in the `where` of the writes too, against a promotion in between.
  private getManageableRoleFilter(
    actorRole: string,
  ): Prisma.EnumSiteRoleFilter | undefined {
    return actorRole === SiteRole.ADMIN
      ? undefined
      : { in: [...MODERATOR_MANAGEABLE_ROLES] };
  }

  private async assertUserBanManageable(
    id: string,
    actorRole: string,
  ): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { role: true },
    });

    if (!user) {
      throw this.createUserNotFoundException();
    }

    if (
      actorRole !== SiteRole.ADMIN &&
      !MODERATOR_MANAGEABLE_ROLES.includes(user.role)
    ) {
      throw new V1ApiException(
        HttpStatus.FORBIDDEN,
        'Only an admin can ban or unban an admin or a moderator',
        ErrorCode.FORBIDDEN,
      );
    }
  }

  private createUserNotFoundException(): V1ApiException {
    return new V1ApiException(
      HttpStatus.NOT_FOUND,
      'User not found',
      ErrorCode.USER_NOT_FOUND,
    );
  }

  private isPrismaError(error: unknown, code: string): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === code
    );
  }
}
