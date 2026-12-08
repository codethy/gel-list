-- CreateEnum
CREATE TYPE "CreatorApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "creatorApprovalStatus" "CreatorApprovalStatus" NOT NULL DEFAULT 'PENDING';

