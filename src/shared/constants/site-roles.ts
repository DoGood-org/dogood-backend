import { SiteRole } from '@prisma/client';

// NOTE: the only place that decides what each site role may do. ADMIN alone changes roles (`SiteAdminV1Guard`);
// MODERATOR has the rest of the admin panel; SUPPORT reads support messages only.
export const SITE_MODERATION_ROLES: readonly string[] = [
  SiteRole.ADMIN,
  SiteRole.MODERATOR,
];

export const SITE_SUPPORT_ROLES: readonly string[] = [
  ...SITE_MODERATION_ROLES,
  SiteRole.SUPPORT,
];

export const MODERATOR_MANAGEABLE_ROLES: readonly SiteRole[] = [
  SiteRole.USER,
  SiteRole.SUPPORT,
];
