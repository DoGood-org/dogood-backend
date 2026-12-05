-- CreateEnum
CREATE TYPE "UserReportStatus" AS ENUM ('PENDING', 'REVIEWED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "UserReportReason" AS ENUM ('ADULT_CONTENT_PHOTO', 'INAPPROPRIATE_NICKNAME', 'PROFANE_DESCRIPTION');

-- CreateTable
CREATE TABLE "UserReport" (
    "id" TEXT NOT NULL,
    "authorUserId" TEXT NOT NULL,
    "targetUserId" TEXT NOT NULL,
    "status" "UserReportStatus" NOT NULL DEFAULT 'PENDING',
    "reason" "UserReportReason" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "UserReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserReport_authorUserId_idx" ON "UserReport"("authorUserId");

-- CreateIndex
CREATE INDEX "UserReport_targetUserId_idx" ON "UserReport"("targetUserId");

-- AddForeignKey
ALTER TABLE "UserReport" ADD CONSTRAINT "UserReport_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserReport" ADD CONSTRAINT "UserReport_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
