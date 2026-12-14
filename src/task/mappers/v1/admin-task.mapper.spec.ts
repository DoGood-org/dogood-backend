import { HostType } from '@prisma/client';
import { AdminTaskHostRowV1 } from 'src/task/interfaces/task';
import { AdminTaskMapperV1 } from 'src/task/mappers/v1/admin-task.mapper';

describe('AdminTaskMapperV1', () => {
  const mapper = new AdminTaskMapperV1();

  describe('toAdminTaskDonateGoal', () => {
    it('should answer null when the task has no goal', () => {
      expect(mapper.toAdminTaskDonateGoal(null, 300, 'UAH')).toBeNull();
    });

    it('should count nothing collected yet as 0', () => {
      expect(mapper.toAdminTaskDonateGoal(500, null, null)).toEqual({
        collected: 0,
        goal: 500,
        remaining: 500,
        currency: null,
      });
    });

    it('should never answer a negative remainder for an overfunded task', () => {
      expect(mapper.toAdminTaskDonateGoal(500, 800, 'EUR')).toMatchObject({
        collected: 800,
        remaining: 0,
      });
    });

    it('should keep a goal of 0 as a goal', () => {
      expect(mapper.toAdminTaskDonateGoal(0, null, 'USD')).toEqual({
        collected: 0,
        goal: 0,
        remaining: 0,
        currency: 'USD',
      });
    });
  });

  describe('toAdminTaskOrganizer', () => {
    const user = {
      id: 'user-id',
      name: 'Ann',
      userProfile: { avatar: 'https://cdn.test/ann.png' },
    };
    const organization = {
      id: 'org-id',
      name: 'Green Kyiv',
      avatarUrl: 'https://cdn.test/org.png',
    };

    it('should answer the user for a user-hosted task', () => {
      const host: AdminTaskHostRowV1 = {
        type: HostType.USER,
        user,
        organization: null,
      };

      expect(mapper.toAdminTaskOrganizer(host)).toEqual({
        type: HostType.USER,
        id: 'user-id',
        name: 'Ann',
        avatar: 'https://cdn.test/ann.png',
      });
    });

    it('should answer the organization for an organization-hosted task', () => {
      const host: AdminTaskHostRowV1 = {
        type: HostType.ORGANIZATION,
        user: null,
        organization,
      };

      expect(mapper.toAdminTaskOrganizer(host)).toEqual({
        type: HostType.ORGANIZATION,
        id: 'org-id',
        name: 'Green Kyiv',
        avatar: 'https://cdn.test/org.png',
      });
    });

    it.each([
      ['no profile', null],
      ['an empty avatar', { avatar: '' }],
    ])(
      'should answer avatar null for a user with %s',
      (_label, userProfile) => {
        expect(
          mapper.toAdminTaskOrganizer({
            type: HostType.USER,
            user: { ...user, userProfile },
            organization: null,
          })?.avatar,
        ).toBeNull();
      },
    );

    it('should answer null when the host has neither a user nor an organization', () => {
      expect(
        mapper.toAdminTaskOrganizer({
          type: HostType.USER,
          user: null,
          organization: null,
        }),
      ).toBeNull();
    });
  });

  describe('toAdminTaskLocation', () => {
    it('should answer null for a task without a location', () => {
      expect(mapper.toAdminTaskLocation(null)).toBeNull();
      expect(mapper.toAdminTaskLocationDetails(null)).toBeNull();
    });

    it("should turn the reference's empty strings into null", () => {
      expect(
        mapper.toAdminTaskLocationDetails({
          name: '',
          latitude: null,
          longitude: null,
          location: { country: 'Ukraine', region: '', city: '' },
        }),
      ).toEqual({
        name: null,
        country: 'Ukraine',
        region: null,
        city: null,
        latitude: null,
        longitude: null,
      });
    });
  });

  describe('toAdminTaskListItem', () => {
    it('should answer image null for an empty picture URL', () => {
      expect(
        mapper.toAdminTaskListItem({
          id: 'task-id',
          title: 'Feed cats',
          imageUrl: '',
          status: 'PENDING',
          categories: [],
          taskLocation: null,
          host: { type: HostType.USER, user: null, organization: null },
        }).image,
      ).toBeNull();
    });
  });
});
