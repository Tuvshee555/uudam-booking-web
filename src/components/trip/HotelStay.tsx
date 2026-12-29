"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, ExternalLink, Images, MapPin, Star, X } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";

import MediaGallery from "@/components/trip/MediaGallery";
import { hotelHeading, type HotelPhoto, type ShownHotel } from "@/lib/hotelCatalogue";
import { formatHotelName } from "@/lib/hotelLinks";
import { isAllowedImageHost } from "@/lib/imageHosts";
import { mediaKind } from "@/lib/media";
import { cn } from "@/lib/utils";

function Photo({ photo, alt, sizes, fit = "cover" }: { photo: HotelPhoto; alt: string; sizes: string; fit?: "cover" | "contain" }) {
  const className = fit === "cover" ? "object-cover photo-zoom" : "object-contain";
  // A pasted photo can live on any host; next/image refuses unknown ones.
  if (isAllowedImageHost(photo.url)) return <Image src={photo.url} alt={alt} fill sizes={sizes} className={className} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={photo.url} alt={alt} loading="lazy" className={cn("absolute inset-0 h-full w-full", className)} />;
}

function PhotoViewer({ photos, name, start, onClose }: { photos: HotelPhoto[]; name: string; start: number; onClose: () => void }) {
  const [index, setIndex] = useState(start);
  const step = (by: number) => setIndex((current) => (current + by + photos.length) % photos.length);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const by = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (by) setIndex((current) => (current + by + photos.length) % photos.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photos.length]);
  const [touch, setTouch] = useState<number | null>(null);
  const photo = photos[index];
  const round = "flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold";
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content aria-describedby={undefined} className="site-theme fixed inset-0 z-[80] flex flex-col bg-[#06121f] text-white focus:outline-none">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <DialogPrimitive.Title className="truncate text-[16px] font-semibold">{name}</DialogPrimitive.Title>
              <p className="text-[13px] tabular-nums text-white/80">{index + 1} / {photos.length}{photo.caption ? ` · ${photo.caption}` : ""}</p>
            </div>
            <DialogPrimitive.Close className={round} aria-label="Хаах"><X className="h-5 w-5" aria-hidden="true" /></DialogPrimitive.Close>
          </div>
          <div
            className="relative min-h-0 flex-1"
            onTouchStart={(event) => setTouch(event.touches[0].clientX)}
            onTouchEnd={(event) => {
              const moved = touch === null ? 0 : event.changedTouches[0].clientX - touch;
              if (Math.abs(moved) > 40) step(moved < 0 ? 1 : -1);
              setTouch(null);
            }}
          >
            <Photo photo={photo} alt={photo.caption || name} sizes="100vw" fit="contain" />
            {photos.length > 1 && (
              <>
                <button type="button" onClick={() => step(-1)} aria-label="Өмнөх зураг" className={cn(round, "absolute left-3 top-1/2 -translate-y-1/2")}><ChevronLeft className="h-6 w-6" aria-hidden="true" /></button>
                <button type="button" onClick={() => step(1)} aria-label="Дараагийн зураг" className={cn(round, "absolute right-3 top-1/2 -translate-y-1/2")}><ChevronRight className="h-6 w-6" aria-hidden="true" /></button>
              </>
            )}
          </div>
          <p className="min-h-11 px-4 py-3 text-center text-[12.5px] text-white/80">
            {photo.source && <a href={photo.source} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Зураг: {photo.credit || new URL(photo.source).hostname.replace(/^www\./, "")}</a>}
          </p>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** One big photo and up to three beside it, the way a hotel's own page opens. */
function PhotoMosaic({ photos, name, wide }: { photos: HotelPhoto[]; name: string; wide: boolean }) {
  const [viewing, setViewing] = useState<number | null>(null);
  const tiles = photos.slice(0, 4);
  const side = tiles.length - 1;
  return (
    <>
      <div className={cn("relative grid gap-1.5 overflow-hidden rounded-xl", side > 0 && "grid-cols-3", side > 0 && wide && "sm:grid-cols-[2.2fr_1fr] sm:grid-rows-3")}>
        {tiles.map((photo, index) => (
          <button
            key={photo.url}
            type="button"
            onClick={() => setViewing(index)}
            aria-label={`${name}: ${photo.caption || "зураг"}, томруулах`}
            className={cn("group relative block overflow-hidden bg-secondary focus-visible:z-10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-gold",
              index === 0 ? cn("aspect-[16/10]", side > 0 && "col-span-3", side > 0 && wide && "sm:col-span-1 sm:row-span-3 sm:aspect-auto sm:min-h-[22rem]")
                : cn("aspect-[4/3]", side === 1 && "col-span-3 aspect-[16/7]", side === 2 && index === 2 && "col-span-2 aspect-auto", wide && "sm:col-span-1 sm:aspect-auto",
                  wide && side === 1 && "sm:row-span-3", wide && side === 2 && index === 1 && "sm:row-span-2"))}
          >
            <Photo photo={photo} alt={photo.caption ? `${name}, ${photo.caption}` : name} sizes={index === 0 ? "(max-width: 1023px) 100vw, 640px" : "(max-width: 1023px) 33vw, 280px"} />
          </button>
        ))}
        <button type="button" onClick={() => setViewing(0)}
          className="absolute left-3 top-3 inline-flex h-9 items-center gap-2 rounded-full bg-white px-3.5 text-[13px] font-semibold text-navy-night shadow-md focus-ring">
          <Images className="h-4 w-4" aria-hidden="true" />{photos.length} зураг
        </button>
      </div>
      {viewing !== null && <PhotoViewer photos={photos} name={name} start={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

/** A text pasted from a PDF breaks its lines in the middle of a sentence; only a finished sentence keeps its break. */
const joinedLines = (text: string) => text.replace(/([^.!?:\n])[ \t]*\r?\n[ \t]*(?=[\p{Ll}\d(])/gu, "$1 ");

function Hotel({ hotel, wide }: { hotel: ShownHotel; wide: boolean }) {
  const own = hotel.media.filter((item) => mediaKind(item.url) === "image");
  const other = hotel.media.filter((item) => mediaKind(item.url) !== "image");
  const photos = [...own.map((item) => ({ url: item.url, caption: item.caption })), ...hotel.photos];
  const heading = hotelHeading(hotel.name, hotel.stars);
  const name = formatHotelName(heading.name);
  return (
    <article>
      {photos.length > 0 && <PhotoMosaic photos={photos} name={name} wide={wide} />}
      <div className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-3", photos.length > 0 && "mt-4")}>
        <div className="min-w-0">
          {heading.stars && (
            <p className="flex gap-0.5" role="img" aria-label={`${heading.stars} од`}>
              {Array.from({ length: heading.stars }, (_, index) => <Star key={index} className="h-4 w-4 fill-gold text-gold" aria-hidden="true" />)}
            </p>
          )}
          <h3 className="mt-1 text-[20px] font-semibold leading-snug text-foreground">{name}</h3>
          {hotel.city && <p className="mt-1 flex items-center gap-1.5 text-[14px] text-foreground"><MapPin className="h-4 w-4 text-gold-text" aria-hidden="true" />{hotel.city}</p>}
        </div>
        {hotel.url && (
          <a href={hotel.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-[13.5px] font-semibold text-foreground hover:border-primary focus-ring print:hidden">
            Буудлын сайт<ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
      </div>
      {hotel.description && <p className="mt-3 max-w-[70ch] whitespace-pre-line text-[14.5px] leading-relaxed text-foreground">{joinedLines(hotel.description)}</p>}
      {other.length > 0 && <div className="mt-4"><MediaGallery items={other} title={name} /></div>}
    </article>
  );
}

/** The trip's hotels: real photos first. One or two hotels get the full width, more stand two in a row. */
export default function HotelStay({ hotels }: { hotels: ShownHotel[] }) {
  const pictured = hotels.filter((hotel) => hotel.photos.length > 0 || hotel.media.length > 0);
  const named = hotels.filter((hotel) => !pictured.includes(hotel));
  const wide = pictured.length <= 2;
  return (
    <div className="space-y-10">
      {pictured.length > 0 && (
        <div className={cn("grid gap-x-6 gap-y-10", !wide && "sm:grid-cols-2")}>
          {pictured.map((hotel) => <Hotel key={hotel.name} hotel={hotel} wide={wide} />)}
        </div>
      )}
      {named.length > 0 && <div className="space-y-6">{named.map((hotel) => <Hotel key={hotel.name} hotel={hotel} wide={false} />)}</div>}
    </div>
  );
}
