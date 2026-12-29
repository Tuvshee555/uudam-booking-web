import { cache } from "react";

import type { CatalogueHotel, HotelPhoto } from "@/lib/hotelCatalogue";
import { pageData } from "@/server/pageData";
import { prisma, withPrismaRetry } from "@/server/prisma";

/** The shared hotels with photos (table `Hotel`), kept with the other page rows. */
export const getHotelCatalogue = cache(pageData("hotels", async (): Promise<CatalogueHotel[]> => {
  const rows = await withPrismaRetry(() => prisma.hotel.findMany({ orderBy: { name: "asc" } }));
  return rows.map(({ id, name, aliases, city, stars, website, photos }) => ({
    id, name, aliases, city, stars, website, photos: Array.isArray(photos) ? photos as unknown as HotelPhoto[] : [],
  }));
}, () => ["hotels"]));
