-- CreateTable
CREATE TABLE "file" (
    "hash" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" BIGINT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "detection" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "storedAt" TIMESTAMP(3),

    CONSTRAINT "file_pkey" PRIMARY KEY ("hash")
);

-- CreateTable
CREATE TABLE "fileUse" (
    "hash" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isNSFW" BOOLEAN NOT NULL DEFAULT false,
    "uploaderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fileUse_pkey" PRIMARY KEY ("hash","clientId")
);

-- CreateIndex
CREATE INDEX "fileUse_clientId_idx" ON "fileUse"("clientId");

-- CreateIndex
CREATE INDEX "fileUse_uploaderId_idx" ON "fileUse"("uploaderId");

-- AddForeignKey
ALTER TABLE "fileUse" ADD CONSTRAINT "fileUse_hash_fkey" FOREIGN KEY ("hash") REFERENCES "file"("hash") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fileUse" ADD CONSTRAINT "fileUse_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "oauthClient"("clientId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fileUse" ADD CONSTRAINT "fileUse_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
