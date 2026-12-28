-- CreateTable
CREATE TABLE "pendingPurge" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pendingPurge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pendingPurge_clientId_idx" ON "pendingPurge"("clientId");

-- AddForeignKey
ALTER TABLE "pendingPurge" ADD CONSTRAINT "pendingPurge_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "oauthClient"("clientId") ON DELETE CASCADE ON UPDATE CASCADE;
