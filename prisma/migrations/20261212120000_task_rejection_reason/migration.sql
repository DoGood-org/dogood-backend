-- AlterTable
-- NOTE: IF NOT EXISTS — the open PR #151 (`task_add_field`) adds the same column in
-- `20261121162244_add_task_rejection_reason`, which sorts first; on a fresh database this one is then a no-op.
ALTER TABLE "Task" ADD COLUMN IF NOT EXISTS "rejectionReason" TEXT;
