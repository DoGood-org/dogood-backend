import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@database/prisma.service';
import {
  AdminUserSortFieldV1,
  AdminUsersParamsV1,
  AdminUsersResponseV1,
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
}
