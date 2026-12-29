-- Hotels with real photos, shared by every trip that names them (src/lib/hotelCatalogue.ts).
CREATE TABLE "Hotel" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliases" TEXT[],
    "city" TEXT,
    "stars" INTEGER,
    "website" TEXT,
    "photos" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Hotel_pkey" PRIMARY KEY ("id")
);
