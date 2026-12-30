import {
  CategoryType,
  HostType,
  NotificationType,
  OrganizationRole,
  TaskStatus,
} from '@prisma/client';
import { SuccessCode } from '@shared/constants/api-codes';
import { NOTIFICATION_CONTENT_LIMITS } from 'src/notification/interfaces/notification';

export interface TaskHostAccess {
  hostId: string;
  type: HostType;
  userId: string | null;
  organizationId: string | null;
}

export enum TaskModifyAccessResult {
  TASK_NOT_FOUND = 'TASK_NOT_FOUND',
  NOT_AUTHORIZED = 'NOT_AUTHORIZED',
  ALLOWED = 'ALLOWED',
}

export enum TaskStatusAccessResult {
  TASK_NOT_FOUND = 'TASK_NOT_FOUND',
  HOST_USER_STATUS_FORBIDDEN = 'HOST_USER_STATUS_FORBIDDEN',
  ORGANIZATION_STATUS_FORBIDDEN = 'ORGANIZATION_STATUS_FORBIDDEN',
  NOT_AUTHORIZED = 'NOT_AUTHORIZED',
  ALLOWED = 'ALLOWED',
}

export interface TaskGeoSearchParams {
  latitude: number;
  longitude: number;
  radiusKm: number;
}

export interface TaskCoordinatesV1 {
  lat: number;
  lng: number;
}

export interface TaskRowV1 {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  startDate: Date;
  endDate: Date | null;
  status: TaskStatus;
  categories: CategoryType[];
  amount: number | null;
  currentAmount: number | null;
  currency: string | null;
  requirements: string | null;
  taskLocation: {
    name: string | null;
    latitude: number | null;
    longitude: number | null;
  } | null;
  host: {
    type: HostType;
    user: {
      id: string;
      name: string;
      createdAt: Date;
      updatedAt: Date;
      userProfile: { avatar: string | null } | null;
    } | null;
    organization: {
      id: string;
      name: string;
      avatarUrl: string | null;
      createdAt: Date;
    } | null;
  };
  participants: { user: { id: string; name: string } }[];
}

export interface TaskHostUserV1 {
  id: string;
  name: string;
  avatar: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskHostOrganizationV1 {
  id: string;
  name: string;
  avatar: string | null;
  createdAt: Date;
}

export interface TaskHostV1 {
  type: HostType;
  user: TaskHostUserV1 | null;
  organization: TaskHostOrganizationV1 | null;
}

export interface TaskJoinedUserV1 {
  id: string;
  name: string;
}

// NOTE: legacy `startTime` has no column in the current schema, so it is absent from the response by design.
export interface TaskV1 {
  id: string;
  title: string;
  description: string;
  picture: string | null;
  startDate: Date;
  endDate: Date | null;
  location: TaskCoordinatesV1 | null;
  locationName: string | null;
  amount: number | null;
  currentAmount: number | null;
  currency: string | null;
  requirements: string | null;
  status: TaskStatus;
  categories: CategoryType[];
  host: TaskHostV1;
  joinedUsers: TaskJoinedUserV1[];
}

export interface TaskResponseV1 {
  status: 'success';
  code: SuccessCode;
  data: { task: TaskV1 };
}

// NOTE: task reads are public, so the rejection reason is answered only here, to whoever may change the status.
export interface TaskWithRejectionReasonV1 extends TaskV1 {
  rejectionReason: string | null;
}

export interface TaskStatusResponseV1 {
  status: 'success';
  code: SuccessCode;
  data: { task: TaskWithRejectionReasonV1 };
}

export interface TasksResponseV1 {
  status: 'success';
  code: SuccessCode;
  data: { tasks: TaskV1[] };
}

// NOTE: raw strings parsed by hand like the other v1 lists (notification, admin organizations):
// garbage falls back to the defaults instead of a 400.
export interface TasksPageParamsV1 {
  page?: string;
  limit?: string;
}

export interface TasksPageBoundsV1 {
  page: number;
  limit: number;
}

export interface TasksPaginationV1 {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedTasksResponseV1 extends TasksResponseV1 {
  pagination: TasksPaginationV1;
}

export interface TaskDeletedResponseV1 {
  status: 'success';
  code: SuccessCode;
}

export interface CreateTaskRequestV1 {
  title: string;
  description: string;
  picture?: string;
  isOrganization: boolean;
  organizationId?: string;
  startDate: string;
  startTime: string;
  endDate?: string;
  location?: TaskCoordinatesV1;
  locationName?: string;
  amount?: number;
  currentAmount?: number;
  currency?: string;
  requirements?: string;
  categories: CategoryType[];
}

export interface UpdateTaskRequestV1 {
  title?: string;
  description?: string;
  picture?: string;
  startDate?: string | Date;
  startTime?: string | Date;
  endDate?: string | Date;
  amount?: number;
  currentAmount?: number;
  currency?: string;
  requirements?: string;
  location?: TaskCoordinatesV1;
  locationName?: string;
  categories?: CategoryType[];
}

// NOTE: `update` is validated in the gateway against the v1 update schema, hence `unknown`.
export interface UpdateTaskSocketPayloadV1 {
  taskId: string;
  update: unknown;
}

export interface UpdateTaskStatusRequestV1 {
  status: TaskStatus;
  rejectionReason?: string | null;
}

export interface SearchTasksRequestV1 {
  title?: string;
  categories?: CategoryType[];
  locationName?: string;
  location?: TaskCoordinatesV1;
  radiusKm?: number;
}

export enum TaskSortFieldV2 {
  TITLE = 'title',
  START_DATE = 'startDate',
  CREATED_AT = 'createdAt',
}

export interface TaskHostV2 {
  id: string;
  type: HostType;
  name: string | null;
  avatar: string | null;
}

export interface TaskRowV2 {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  startDate: Date;
  endDate: Date | null;
  status: TaskStatus;
  categories: CategoryType[];
  amount: number | null;
  currentAmount: number | null;
  currency: string | null;
  requirements: string | null;
  createdAt: Date;
  taskLocation: {
    name: string | null;
    latitude: number | null;
    longitude: number | null;
  } | null;
  host: {
    id: string;
    type: HostType;
    user: {
      name: string;
      userProfile: { avatar: string | null } | null;
    } | null;
    organization: { name: string; avatarUrl: string | null } | null;
  };
}

export interface TaskV2 {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  startDate: Date;
  endDate: Date | null;
  status: TaskStatus;
  categories: CategoryType[];
  amount: number | null;
  currentAmount: number | null;
  currency: string | null;
  requirements: string | null;
  locationName: string | null;
  latitude: number | null;
  longitude: number | null;
  host: TaskHostV2;
  createdAt: Date;
}

// NOTE: see TaskWithRejectionReasonV1.
export interface TaskWithRejectionReasonV2 extends TaskV2 {
  rejectionReason: string | null;
}

export interface TaskParticipantRowV2 {
  createdAt: Date;
  user: {
    id: string;
    name: string;
    userProfile: { avatar: string | null } | null;
  };
}

export interface TaskParticipantV2 {
  id: string;
  name: string;
  avatar: string | null;
  joinedAt: Date;
}

export interface GetTasksRequestV2 {
  search?: string;
  categories?: CategoryType[];
  locationName?: string;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  sort?: TaskSortFieldV2;
  sortDirection?: 'asc' | 'desc';
  skip?: number;
  limit?: number;
}

export interface GetTaskParticipantsRequestV2 {
  skip?: number;
  limit?: number;
}

export interface CreateTaskRequestV2 {
  title: string;
  description: string;
  imageUrl?: string;
  isOrganization: boolean;
  organizationId?: string;
  startDate: string;
  endDate?: string;
  latitude?: number;
  longitude?: number;
  locationName?: string;
  amount?: number;
  currentAmount?: number;
  currency?: string;
  requirements?: string;
  categories: CategoryType[];
}

export interface UpdateTaskRequestV2 {
  title?: string;
  description?: string;
  imageUrl?: string;
  startDate?: string;
  endDate?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationName?: string;
  amount?: number;
  currentAmount?: number;
  currency?: string;
  requirements?: string;
  categories?: CategoryType[];
}

export interface UpdateTaskStatusRequestV2 {
  status: TaskStatus;
  rejectionReason?: string | null;
}

export const TASKS_PAGE_LIMITS_V1 = {
  DEFAULT: 12,
  MAX: 100,
} as const;

// NOTE: per-IP limit on `POST /api/v1/task`, off when `IS_TASK_RATE_LIMIT_ENABLED=false` (test environments only).
export const TASK_CREATE_THROTTLER_V1 = {
  name: 'task-create-v1',
  ttl: 5 * 60 * 1000,
  limit: 20,
} as const;

export const TASK_STATUS_NOTIFICATION_TYPES: Partial<
  Record<TaskStatus, NotificationType>
> = {
  [TaskStatus.COMPLETED]: NotificationType.TASK_COMPLETED,
  [TaskStatus.REJECTED]: NotificationType.TASK_REJECTED,
  [TaskStatus.CLOSED]: NotificationType.TASK_CLOSED,
};

// NOTE: the rejection reason travels in the notification metadata, so it keeps to its limits (length, no HTML tags)
// or the notification would be refused.
export const TASK_REJECTION_REASON_MAX_LENGTH =
  NOTIFICATION_CONTENT_LIMITS.METADATA_VALUE_MAX_LENGTH;

export const TASK_ORGANIZER_ROLES: OrganizationRole[] = [
  OrganizationRole.ADMIN,
  OrganizationRole.MODERATOR,
];

export interface TaskOrganizersHostRow {
  user: { id: string; deletedAt: Date | null } | null;
  organization: { members: { userId: string }[] } | null;
}

export interface TaskOrganizersNotificationData {
  taskId: string;
  taskTitle: string;
  status: TaskStatus;
  rejectionReason: string | null;
  recipientIds: string[];
}

export interface TaskStatusNotificationData {
  taskId: string;
  taskTitle: string;
  status: TaskStatus;
  rejectionReason: string | null;
  participantIds: string[];
}

// ---------- admin (v1) ----------

// NOTE: the admin panel moderates with `confirmed` / `rejected`; TaskStatus has no CONFIRMED, so a confirmed task
// becomes CREATED (human's decision 2026-12-12) and a task waiting for moderation is PENDING (the create default).
export enum AdminTaskModerationStatusV1 {
  CONFIRMED = 'confirmed',
  REJECTED = 'rejected',
}

export const ADMIN_TASK_MODERATION_TARGET_STATUSES_V1: Record<
  AdminTaskModerationStatusV1,
  TaskStatus
> = {
  [AdminTaskModerationStatusV1.CONFIRMED]: TaskStatus.CREATED,
  [AdminTaskModerationStatusV1.REJECTED]: TaskStatus.REJECTED,
};

// NOTE: only tasks that have not started can be moderated; a decision may be changed (CREATED <-> REJECTED).
// IN_PROGRESS / COMPLETED / CLOSED answer 409 so a confirm never rewinds a finished task to CREATED.
export const ADMIN_TASK_MODERATABLE_STATUSES_V1: readonly TaskStatus[] = [
  TaskStatus.PENDING,
  TaskStatus.CREATED,
  TaskStatus.REJECTED,
];

export const ADMIN_TASK_LIMITS_V1 = {
  SEARCH_MAX_LENGTH: 100,
  PAGE_SIZE_DEFAULT: 20,
  PAGE_SIZE_MAX: 20,
} as const;

export interface AdminTasksParamsV1 {
  search?: string;
  category?: CategoryType;
  status?: TaskStatus;
  page?: number;
  limit?: number;
}

export interface UpdateAdminTaskStatusDataV1 {
  status: AdminTaskModerationStatusV1;
  description?: string | null;
}

export interface AdminTaskHostRowV1 {
  type: HostType;
  user: {
    id: string;
    name: string;
    userProfile: { avatar: string | null } | null;
  } | null;
  organization: { id: string; name: string; avatarUrl: string | null } | null;
}

export interface AdminTaskPlaceRowV1 {
  country: string;
  region: string;
  city: string;
}

export interface AdminTaskListRowV1 {
  id: string;
  title: string;
  imageUrl: string | null;
  status: TaskStatus;
  categories: CategoryType[];
  taskLocation: { name: string | null; location: AdminTaskPlaceRowV1 } | null;
  host: AdminTaskHostRowV1;
}

export interface AdminTaskRowV1 {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  status: TaskStatus;
  rejectionReason: string | null;
  categories: CategoryType[];
  startDate: Date;
  endDate: Date | null;
  amount: number | null;
  currentAmount: number | null;
  currency: string | null;
  requirements: string | null;
  createdAt: Date;
  taskLocation: {
    name: string | null;
    latitude: number | null;
    longitude: number | null;
    location: AdminTaskPlaceRowV1;
  } | null;
  host: AdminTaskHostRowV1;
}

export interface AdminTaskOrganizerV1 {
  type: HostType;
  id: string;
  name: string;
  avatar: string | null;
}

export interface AdminTaskLocationV1 {
  name: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
}

export interface AdminTaskLocationDetailsV1 extends AdminTaskLocationV1 {
  latitude: number | null;
  longitude: number | null;
}

export interface AdminTaskDonateGoalV1 {
  collected: number;
  goal: number;
  remaining: number;
  currency: string | null;
}

export interface AdminTaskListItemV1 {
  id: string;
  image: string | null;
  title: string;
  location: AdminTaskLocationV1 | null;
  organizedBy: AdminTaskOrganizerV1 | null;
  status: TaskStatus;
  categories: CategoryType[];
}

export interface AdminTaskV1 {
  id: string;
  image: string | null;
  title: string;
  description: string;
  status: TaskStatus;
  rejectionReason: string | null;
  categories: CategoryType[];
  startDate: Date;
  endDate: Date | null;
  location: AdminTaskLocationDetailsV1 | null;
  organizedBy: AdminTaskOrganizerV1 | null;
  donateGoal: AdminTaskDonateGoalV1 | null;
  requirements: string | null;
  createdAt: Date;
}

export interface AdminTasksPaginationV1 {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface AdminTasksResponseV1 {
  status: 'success';
  code: SuccessCode.TASKS_RETRIEVED;
  data: { tasks: AdminTaskListItemV1[] };
  pagination: AdminTasksPaginationV1;
}

export interface AdminTaskResponseV1 {
  status: 'success';
  code: SuccessCode.TASK_RETRIEVED | SuccessCode.TASK_STATUS_UPDATED;
  data: AdminTaskV1;
}

export interface AdminTaskDeletedResponseV1 {
  status: 'success';
  code: SuccessCode.TASK_DELETED;
  data: { id: string };
}
