import { PrismaClient, SiteRole, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const SALT_ROUNDS = 10;
const DEFAULT_PASSWORD = 'Password123!';

const LOCALE_USERS = [
  { email: 'test-uk@example.com', name: 'Test Uk', language: 'uk' },
  { email: 'test-de@example.com', name: 'Test De', language: 'de' },
  { email: 'test-fr@example.com', name: 'Test Fr', language: 'en' },
];

const STAFF_USERS = [
  {
    email: 'moderator@example.com',
    name: 'Moderator',
    role: SiteRole.MODERATOR,
  },
  { email: 'support@example.com', name: 'Support', role: SiteRole.SUPPORT },
];

export interface BaseUserSeedResult {
  admin: User;
  staffUsers: User[];
  localeUsers: User[];
}

export async function seedBaseUsers(
  prismaClient: PrismaClient,
): Promise<BaseUserSeedResult> {
  const password = await bcrypt.hash(DEFAULT_PASSWORD, SALT_ROUNDS);

  const admin = await prismaClient.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      email: 'admin@example.com',
      name: 'Admin',
      password,
      role: SiteRole.ADMIN,
      isEmailVerified: true,
      userProfile: { create: { bio: 'Seeded administrator' } },
      userSettings: { create: {} },
    },
  });

  const staffUsers: User[] = [];

  for (const { email, name, role } of STAFF_USERS) {
    const user = await prismaClient.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        name,
        password,
        role,
        isEmailVerified: true,
        userSettings: { create: {} },
      },
    });

    staffUsers.push(user);
  }

  const localeUsers: User[] = [];

  for (const { email, name, language } of LOCALE_USERS) {
    const user = await prismaClient.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        name,
        password,
        userSettings: { create: { language } },
      },
    });

    localeUsers.push(user);
  }

  return { admin, staffUsers, localeUsers };
}
