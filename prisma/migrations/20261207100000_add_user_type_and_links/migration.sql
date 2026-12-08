-- CreateEnum
CREATE TYPE "UserType" AS ENUM ('COLLECTOR', 'BREAKER', 'CONTENT_CREATOR');

-- AlterTable
ALTER TABLE "BreakerProfile" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "linkEbay" VARCHAR(300),
ADD COLUMN     "linkFanaticsLive" VARCHAR(300),
ADD COLUMN     "linkInstagram" VARCHAR(300),
ADD COLUMN     "linkWebsite" VARCHAR(300),
ADD COLUMN     "linkWhatnot" VARCHAR(300),
ADD COLUMN     "linkYouTube" VARCHAR(300),
ADD COLUMN     "userType" "UserType";

-- CreateIndex
CREATE UNIQUE INDEX "BreakerProfile_userId_key" ON "BreakerProfile"("userId");

-- AddForeignKey
ALTER TABLE "BreakerProfile" ADD CONSTRAINT "BreakerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

