import { CategoryType, TaskStatus } from '@prisma/client';
import { getAdminTasksRequestSchemaV1 } from 'src/task/dtos/requests/v1/get-admin-tasks-request.dto';
import { updateAdminTaskStatusRequestSchemaV1 } from 'src/task/dtos/requests/v1/update-admin-task-status-request.dto';
import { NOTIFICATION_CONTENT_LIMITS } from 'src/notification/interfaces/notification';
import {
  ADMIN_TASK_LIMITS_V1,
  AdminTaskModerationStatusV1,
} from 'src/task/interfaces/task';

describe('admin task request schemas', () => {
  describe('getAdminTasksRequestSchemaV1', () => {
    const parse = (
      query: Record<string, unknown>,
    ): ReturnType<typeof getAdminTasksRequestSchemaV1.safeParse> =>
      getAdminTasksRequestSchemaV1.safeParse(query);

    it('should accept no filters at all', () => {
      expect(parse({})).toEqual({ success: true, data: {} });
    });

    it('should trim the search', () => {
      expect(parse({ search: '  park  ' }).data).toEqual({ search: 'park' });
    });

    it.each(['', '   ', 'a'.repeat(101)])(
      'should refuse the search %j',
      (search) => {
        expect(parse({ search }).success).toBe(false);
      },
    );

    it.each([
      ['nature', CategoryType.NATURE],
      ['Animal', CategoryType.ANIMAL],
      ['FOOD', CategoryType.FOOD],
    ])('should read the category %j case-insensitively', (category, parsed) => {
      expect(parse({ category }).data).toEqual({ category: parsed });
    });

    it.each([
      ['pending', TaskStatus.PENDING],
      ['Rejected', TaskStatus.REJECTED],
      ['IN_PROGRESS', TaskStatus.IN_PROGRESS],
    ])('should read the status %j case-insensitively', (status, parsed) => {
      expect(parse({ status }).data).toEqual({ status: parsed });
    });

    it.each([
      { category: 'SPORT' },
      { status: 'confirmed' },
      { status: '' },
      { category: ['NATURE', 'FOOD'] },
    ])('should refuse the unknown filter %j', (query) => {
      expect(parse(query).success).toBe(false);
    });

    it('should coerce page and limit from the query string', () => {
      expect(parse({ page: '2', limit: '5' }).data).toEqual({
        page: 2,
        limit: 5,
      });
    });

    it.each([
      { page: '0' },
      { page: '1.5' },
      { page: 'abc' },
      { limit: '0' },
      { limit: '21' },
    ])('should refuse the page bounds %j', (query) => {
      expect(parse(query).success).toBe(false);
    });
  });

  describe('updateAdminTaskStatusRequestSchemaV1', () => {
    const parse = (
      body: unknown,
    ): ReturnType<typeof updateAdminTaskStatusRequestSchemaV1.safeParse> =>
      updateAdminTaskStatusRequestSchemaV1.safeParse(body);

    it.each([
      ['confirmed', AdminTaskModerationStatusV1.CONFIRMED],
      ['CONFIRMED', AdminTaskModerationStatusV1.CONFIRMED],
      ['Rejected', AdminTaskModerationStatusV1.REJECTED],
    ])('should read the status %j case-insensitively', (status, parsed) => {
      expect(parse({ status }).data).toEqual({ status: parsed });
    });

    it.each([
      {},
      { status: 'CREATED' },
      { status: 'pending' },
      { status: 1 },
      { status: null },
    ])('should refuse the status in %j', (body) => {
      expect(parse(body).success).toBe(false);
    });

    it('should leave a blank description to the service, so a missing task still answers 404', () => {
      expect(parse({ status: 'rejected', description: '   ' }).data).toEqual({
        status: AdminTaskModerationStatusV1.REJECTED,
        description: '',
      });
    });

    it('should accept a null description', () => {
      expect(parse({ status: 'confirmed', description: null }).success).toBe(
        true,
      );
    });

    it('should accept 500 characters, the notification metadata limit, and refuse 501', () => {
      expect(
        parse({ status: 'rejected', description: 'a'.repeat(500) }).success,
      ).toBe(true);
      expect(
        parse({ status: 'rejected', description: 'a'.repeat(501) }).success,
      ).toBe(false);
    });

    it('should count the length after trimming', () => {
      expect(
        parse({ status: 'rejected', description: ` ${'a'.repeat(500)} ` })
          .success,
      ).toBe(true);
    });

    it.each(['<b>spam</b>', 'see <a href=x>'])(
      'should refuse the HTML in %j, which the notification would refuse too',
      (description) => {
        expect(parse({ status: 'rejected', description }).success).toBe(false);
      },
    );

    it('should allow a bare "<" in the description', () => {
      expect(
        parse({ status: 'rejected', description: 'price < cost' }).success,
      ).toBe(true);
    });

    it('should keep the limit in step with the notification metadata', () => {
      expect(ADMIN_TASK_LIMITS_V1.REJECTION_REASON_MAX_LENGTH).toBe(
        NOTIFICATION_CONTENT_LIMITS.METADATA_VALUE_MAX_LENGTH,
      );
    });

    it('should refuse a description that is not a string', () => {
      expect(parse({ status: 'rejected', description: 42 }).success).toBe(
        false,
      );
    });
  });
});
