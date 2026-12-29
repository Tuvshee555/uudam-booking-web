import type { StayHotel } from "@/lib/hotelLinks";

/**
 * Hotels the agency sells again and again, with their real photos (database table `Hotel`). A trip only writes
 * the hotel's name; the trip page finds the photos by that name, so every trip that names the hotel shows them.
 */
export type CatalogueHotel = {
  id: string;
  name: string;
  aliases: string[];
  city: string | null;
  stars: number | null;
  website: string | null;
  photos: HotelPhoto[];
};

/** `source` is the page the photo came from; `credit` the author and licence when the licence asks for them. */
export type HotelPhoto = { url: string; caption: string; source?: string; credit?: string };

export type ShownHotel = StayHotel & { city: string | null; stars: number | null; photos: HotelPhoto[] };

/** Accents off, lower case, only letters and digits, one space between words. */
function words(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}+/gu, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Words that name no hotel by themselves. */
const GENERIC = new Set(["hotel", "hotels", "resort", "resorts", "spa", "the", "and", "or", "similar", "star", "stars", "beach", "city", "grand"]);

/** Where each catalogue hotel is written in the text, in the text's order; the longest spelling wins a place. */
function hotelsNamedIn(text: string, catalogue: CatalogueHotel[]): { hotels: CatalogueHotel[]; rest: string } {
  let rest = ` ${words(text)} `;
  const found: Array<{ at: number; hotel: CatalogueHotel }> = [];
  const spellings = catalogue
    .flatMap((hotel) => [hotel.name, ...hotel.aliases].map((name) => ({ hotel, name: words(name) })))
    .filter((entry) => entry.name.length >= 5)
    .sort((left, right) => right.name.length - left.name.length);
  for (const { hotel, name } of spellings) {
    const at = rest.indexOf(` ${name} `);
    if (at < 0) continue;
    // Blanked with the same length, so the places of the others stay true.
    rest = rest.slice(0, at + 1) + "|".repeat(name.length) + rest.slice(at + 1 + name.length);
    if (!found.some((entry) => entry.hotel.id === hotel.id)) found.push({ at, hotel });
  }
  return { hotels: found.sort((left, right) => left.at - right.at).map((entry) => entry.hotel), rest };
}

/** A hotel the text also names and the catalogue does not know: Latin words left over after the known names. */
function namesAnother(rest: string): boolean {
  return rest.split(/[\s|]+/).some((word) => /^[a-z]{4,}$/.test(word) && !GENERIC.has(word));
}

/** "Бангкок: A, B эсвэл C" → A, B, C. */
function singleNames(text: string): string[] {
  return text.split(/[,;+]|\sэсвэл\s/u).map((part) => part.replace(/^\s*\p{Script=Cyrillic}[\p{L}\s-]*:\s*/u, "").trim()).filter(Boolean);
}

/** One hotel written twice: "Name", "1. NAME", "Name 5*". */
function sameHotel(left: string, right: string): boolean {
  const key = (name: string) => words(name.replace(/^\s*\d+\s*[.)]\s*/, "").replace(/\s*[3-5]?\s*[*★]+/gu, ""));
  return key(left) === key(right);
}

const STAR_MARK = /(?:([3-5])\s*[*★](?![*★])|([*★]{3,5}))/gu;

/**
 * How a hotel's name stands on the page. A name that ends in its stars shows them as icons; inside a sentence
 * ("5* or similar hotel in the city") they are written out, because taking them away breaks the sentence.
 */
export function hotelHeading(written: string, stars: number | null): { name: string; stars: number | null } {
  const name = written.replace(/^\s*\d+\s*[.)]\s*/, "").trim();
  const marks = [...name.matchAll(STAR_MARK)];
  const last = marks[0];
  if (!marks.length) return { name, stars: /[3-5]\s*од/u.test(name) ? null : stars };
  if (marks.length === 1 && last.index > 0 && last.index + last[0].length === name.length) return { name: name.slice(0, last.index).trim(), stars };
  return { name: name.replace(STAR_MARK, (_, digit?: string, run?: string) => `${digit ?? run?.length} одтой`), stars: null };
}

/** "5*", "★★★★", "5 одтой" as staff wrote it. */
function writtenStars(text: string): number | null {
  const run = /[*★]{3,5}/.exec(text)?.[0].length;
  const digit = /([3-5])\s*(?:[*★]|од)/u.exec(text)?.[1];
  return run ?? (digit ? Number(digit) : null);
}

/**
 * The trip's hotels with their photos. Photos staff put on the trip itself stand before the catalogue's. A text that
 * names several hotels ("A, B") becomes one hotel each; one we do not know stays, as staff wrote it, without photos.
 */
export function withCatalogue(hotels: StayHotel[], catalogue: CatalogueHotel[]): ShownHotel[] {
  const shown: ShownHotel[] = [];
  const add = (hotel: ShownHotel) => {
    const existing = shown.find((entry) => sameHotel(entry.name, hotel.name));
    if (!existing) return void shown.push(hotel);
    for (const label of hotel.soldIn) if (!existing.soldIn.includes(label)) existing.soldIn.push(label);
    for (const photo of hotel.photos) if (!existing.photos.some((entry) => entry.url === photo.url)) existing.photos.push(photo);
    existing.description ||= hotel.description;
    existing.media = [...existing.media, ...hotel.media.filter((item) => !existing.media.some((entry) => entry.url === item.url))];
  };
  const place = (hotel: StayHotel) => {
    const { hotels: known, rest } = hotelsNamedIn(hotel.name, catalogue);
    const parts = known.length && namesAnother(rest) ? singleNames(hotel.name) : [];
    if (parts.length > 1) {
      for (const name of parts) place({ ...hotel, name, url: "", description: "", media: [] });
      return;
    }
    if (!known.length || namesAnother(rest)) {
      add({ ...hotel, soldIn: [...hotel.soldIn], city: null, stars: writtenStars(hotel.name), photos: [] });
      return;
    }
    for (const entry of known) {
      add({
        ...hotel,
        name: entry.name,
        url: known.length === 1 && hotel.url ? hotel.url : entry.website ?? "",
        description: known.length === 1 ? hotel.description : "",
        media: known.length === 1 ? hotel.media : [],
        soldIn: [...hotel.soldIn],
        city: entry.city,
        // What staff wrote for the trip is what the customer is sold.
        stars: known.length === 1 ? writtenStars(hotel.name) ?? entry.stars : entry.stars,
        photos: [...entry.photos],
      });
    }
  };
  hotels.forEach(place);
  return shown;
}

/** Only the hotels these texts name: the rest of the catalogue never travels with the page. */
export function catalogueFor(texts: Array<string | null | undefined>, catalogue: CatalogueHotel[]): CatalogueHotel[] {
  const ids = new Set(texts.flatMap((text) => text ? hotelsNamedIn(text, catalogue).hotels.map((hotel) => hotel.id) : []));
  return catalogue.filter((hotel) => ids.has(hotel.id));
}
