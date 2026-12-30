import { TaskStatus } from '@prisma/client';
import { updateTaskStatusRequestSchemaV1 } from 'src/task/dtos/requests/v1/update-task-status-request.dto';
import { updateTaskStatusRequestSchemaV2 } from 'src/task/dtos/requests/v2/update-task-status-request.dto';
import { TASK_REJECTION_REASON_MAX_LENGTH } from 'src/task/interfaces/task';

describe.each([
  ['v1', updateTaskStatusRequestSchemaV1],
  ['v2', updateTaskStatusRequestSchemaV2],
])('updateTaskStatusRequestSchema %s', (version, schema) => {
  const isAccepted = (body: unknown): boolean => schema.safeParse(body).success;
  const tooLong = 'a'.repeat(TASK_REJECTION_REASON_MAX_LENGTH + 1);

  it('should trim the reason', () => {
    expect(
      schema.parse({ status: TaskStatus.REJECTED, rejectionReason: '  Spam ' }),
    ).toEqual({ status: TaskStatus.REJECTED, rejectionReason: 'Spam' });
  });

  it('should accept exactly the max length', () => {
    expect(
      isAccepted({
        status: TaskStatus.REJECTED,
        rejectionReason: tooLong.slice(1),
      }),
    ).toBe(true);
  });

  it.each([tooLong, '<b>Spam</b>'])(
    'should refuse a bad reason for REJECTED and ignore it for COMPLETED',
    (rejectionReason) => {
      const result = schema.safeParse({
        status: TaskStatus.REJECTED,
        rejectionReason,
      });

      expect(result.error?.issues.map(({ path }) => path)).toEqual([
        ['rejectionReason'],
      ]);
      expect(
        isAccepted({ status: TaskStatus.COMPLETED, rejectionReason }),
      ).toBe(true);
    },
  );

  it.each([undefined, null, '', '   '])(
    'should leave REJECTED with the reason %j to the service in v1 and refuse it in v2',
    (rejectionReason) => {
      expect(isAccepted({ status: TaskStatus.REJECTED, rejectionReason })).toBe(
        version === 'v1',
      );
    },
  );

  it('should accept any other status without a reason', () => {
    expect(isAccepted({ status: TaskStatus.CLOSED })).toBe(true);
  });
});
