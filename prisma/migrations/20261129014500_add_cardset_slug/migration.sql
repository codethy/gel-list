-- AlterTable
ALTER TABLE "CardSet" ADD COLUMN     "slug" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "CardSet_slug_key" ON "CardSet"("slug");
