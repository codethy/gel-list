-- CreateTable
CREATE TABLE "HomepageFeaturedGel" (
    "id" TEXT NOT NULL,
    "portfolioCardId" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HomepageFeaturedGel_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HomepageFeaturedGel_portfolioCardId_key" ON "HomepageFeaturedGel"("portfolioCardId");

-- CreateIndex
CREATE INDEX "HomepageFeaturedGel_order_idx" ON "HomepageFeaturedGel"("order");

-- AddForeignKey
ALTER TABLE "HomepageFeaturedGel" ADD CONSTRAINT "HomepageFeaturedGel_portfolioCardId_fkey" FOREIGN KEY ("portfolioCardId") REFERENCES "PortfolioCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

