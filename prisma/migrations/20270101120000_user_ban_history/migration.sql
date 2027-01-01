-- CreateTable
CREATE TABLE "UserBanHistory" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "banType" "BlockType" NOT NULL,
    "banReason" TEXT NOT NULL,
    "banExpiresAt" TIMESTAMP(3),
    "bannedById" TEXT,
    "unbannedAt" TIMESTAMP(3),
    "unbannedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserBanHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserBanHistory_userId_idx" ON "UserBanHistory"("userId");

-- AddForeignKey
ALTER TABLE "UserBanHistory" ADD CONSTRAINT "UserBanHistory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserBanHistory" ADD CONSTRAINT "UserBanHistory_bannedById_fkey" FOREIGN KEY ("bannedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserBanHistory" ADD CONSTRAINT "UserBanHistory_unbannedById_fkey" FOREIGN KEY ("unbannedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
