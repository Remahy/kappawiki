-- CreateTable
CREATE TABLE "ban" (
    "twitchId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "bannedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ban_pkey" PRIMARY KEY ("twitchId")
);

-- AddForeignKey
ALTER TABLE "ban" ADD CONSTRAINT "ban_bannedById_fkey" FOREIGN KEY ("bannedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "ban" ("twitchId", "reason", "bannedById", "createdAt")
SELECT "account"."accountId", COALESCE("user"."banReason", 'No reason'), "user"."bannedById", COALESCE("user"."bannedAt", CURRENT_TIMESTAMP)
FROM "user"
JOIN "account" ON "account"."userId" = "user"."id" AND "account"."providerId" = 'twitch'
WHERE "user"."banned";

-- DropForeignKey
ALTER TABLE "user" DROP CONSTRAINT "user_bannedById_fkey";

-- AlterTable
ALTER TABLE "session" DROP COLUMN "impersonatedBy";

-- AlterTable
ALTER TABLE "user" DROP COLUMN "banExpires",
DROP COLUMN "banReason",
DROP COLUMN "banned",
DROP COLUMN "bannedAt",
DROP COLUMN "bannedById";
