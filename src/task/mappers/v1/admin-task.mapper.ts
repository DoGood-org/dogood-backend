import { Injectable } from '@nestjs/common';
import { SuccessCode } from '@shared/constants/api-codes';
import {
  AdminTaskDeletedResponseV1,
  AdminTaskDonateGoalV1,
  AdminTaskHostRowV1,
  AdminTaskListItemV1,
  AdminTaskListRowV1,
  AdminTaskLocationDetailsV1,
  AdminTaskLocationV1,
  AdminTaskOrganizerV1,
  AdminTaskPlaceRowV1,
  AdminTaskResponseV1,
  AdminTaskRowV1,
  AdminTasksResponseV1,
} from 'src/task/interfaces/task';

@Injectable()
export class AdminTaskMapperV1 {
  toAdminTasksResponse(
    rows: AdminTaskListRowV1[],
    total: number,
    page: number,
    limit: number,
  ): AdminTasksResponseV1 {
    const totalPages = Math.ceil(total / limit);

    return {
      status: 'success',
      code: SuccessCode.TASKS_RETRIEVED,
      data: { tasks: rows.map((row) => this.toAdminTaskListItem(row)) },
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  toAdminTaskResponse(
    row: AdminTaskRowV1,
    code: AdminTaskResponseV1['code'],
  ): AdminTaskResponseV1 {
    const {
      id,
      title,
      description,
      imageUrl,
      status,
      rejectionReason,
      categories,
      startDate,
      endDate,
      amount,
      currentAmount,
      currency,
      requirements,
      createdAt,
      taskLocation,
      host,
    } = row;

    return {
      status: 'success',
      code,
      data: {
        id,
        image: imageUrl || null,
        title,
        description,
        status,
        rejectionReason,
        categories,
        startDate,
        endDate,
        location: this.toAdminTaskLocationDetails(taskLocation),
        organizedBy: this.toAdminTaskOrganizer(host),
        donateGoal: this.toAdminTaskDonateGoal(amount, currentAmount, currency),
        requirements,
        createdAt,
      },
    };
  }

  toAdminTaskDeletedResponse(id: string): AdminTaskDeletedResponseV1 {
    return { status: 'success', code: SuccessCode.TASK_DELETED, data: { id } };
  }

  toAdminTaskListItem(row: AdminTaskListRowV1): AdminTaskListItemV1 {
    const { id, title, imageUrl, status, categories, taskLocation, host } = row;

    return {
      id,
      image: imageUrl || null,
      title,
      location: this.toAdminTaskLocation(taskLocation),
      organizedBy: this.toAdminTaskOrganizer(host),
      status,
      categories,
    };
  }

  toAdminTaskLocation(
    taskLocation: AdminTaskListRowV1['taskLocation'],
  ): AdminTaskLocationV1 | null {
    if (!taskLocation) {
      return null;
    }

    const { name, location } = taskLocation;

    return this.toAdminTaskPlace(name, location);
  }

  toAdminTaskLocationDetails(
    taskLocation: AdminTaskRowV1['taskLocation'],
  ): AdminTaskLocationDetailsV1 | null {
    if (!taskLocation) {
      return null;
    }

    const { name, latitude, longitude, location } = taskLocation;

    return { ...this.toAdminTaskPlace(name, location), latitude, longitude };
  }

  toAdminTaskOrganizer(host: AdminTaskHostRowV1): AdminTaskOrganizerV1 | null {
    const { type, user, organization } = host;

    if (organization) {
      return {
        type,
        id: organization.id,
        name: organization.name,
        avatar: organization.avatarUrl || null,
      };
    }

    if (user) {
      return {
        type,
        id: user.id,
        name: user.name,
        avatar: user.userProfile?.avatar || null,
      };
    }

    return null;
  }

  // NOTE: no donation goal without `amount`; nothing collected yet counts as 0, an overfunded task has 0 remaining.
  toAdminTaskDonateGoal(
    amount: number | null,
    currentAmount: number | null,
    currency: string | null,
  ): AdminTaskDonateGoalV1 | null {
    if (amount === null) {
      return null;
    }

    const collected = currentAmount ?? 0;

    return {
      collected,
      goal: amount,
      remaining: Math.max(amount - collected, 0),
      currency,
    };
  }

  // NOTE: the Location reference stores '' for an unknown part (it is part of a unique key); the panel gets null.
  private toAdminTaskPlace(
    name: string | null,
    place: AdminTaskPlaceRowV1,
  ): AdminTaskLocationV1 {
    const { country, region, city } = place;

    return {
      name: name || null,
      country: country || null,
      region: region || null,
      city: city || null,
    };
  }
}
