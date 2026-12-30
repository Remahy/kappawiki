-- CreateTable
CREATE TABLE "blockedFile" (
    "hash" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "blockedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "blockedFile_pkey" PRIMARY KEY ("hash")
);

-- AddForeignKey
ALTER TABLE "blockedFile" ADD CONSTRAINT "blockedFile_blockedById_fkey" FOREIGN KEY ("blockedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

