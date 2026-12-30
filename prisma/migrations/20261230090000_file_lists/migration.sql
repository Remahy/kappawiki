-- AlterTable
ALTER TABLE "file" ADD COLUMN     "refusal" TEXT;

-- AlterTable
ALTER TABLE "fileUse" ADD COLUMN     "listedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "fileList" (
    "clientId" TEXT NOT NULL,
    "finishedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fileList_pkey" PRIMARY KEY ("clientId")
);

-- AddForeignKey
ALTER TABLE "fileList" ADD CONSTRAINT "fileList_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "oauthClient"("clientId") ON DELETE CASCADE ON UPDATE CASCADE;

