"use client";

import { useEffect, useState } from "react";
import { FileDown, Loader2 } from "lucide-react";

import { track } from "@/lib/analytics";
import { cn } from "@/lib/utils";

/**
 * Photos below the first screen are lazy-loaded, and the browser does not
 * fetch them for printing: the saved PDF showed an empty grey box for every
 * day photo the visitor had not scrolled past. Switch them to eager and wait
 * (bounded) until they have arrived before opening the print dialog.
 */
function loadEveryImage(timeoutMs: number): Promise<void> {
  // A trip page prints only its compact sheet, so only its photos are needed.
  const sheet = document.querySelectorAll<HTMLImageElement>("[data-print-sheet] img");
  const images = sheet.length ? Array.from(sheet) : Array.from(document.images);
  for (const image of images) {
    if (image.loading === "lazy") image.loading = "eager";
  }
  const pending = images
    .filter((image) => !(image.complete && image.naturalWidth > 0))
    .map(
      (image) =>
        new Promise<void>((resolve) => {
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener("error", () => resolve(), { once: true });
        }),
    );
  return Promise.race([
    Promise.all(pending).then(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

/**
 * The one way to take the programme along, so it has to look like it. A trip with its own PDF file opens that:
 * it works everywhere, Messenger's browser too, and can be forwarded. Without one, the browser's print dialog
 * saves TripPrintSheet (a few pages: prices, the day-by-day plan, three photos) as a PDF.
 */
export default function DownloadTripButton({ href, tripId, className }: { href?: string | null; tripId?: string; className?: string }) {
  const [preparing, setPreparing] = useState(false);

  // Ctrl+P / the browser menu skip this button; at least start the downloads.
  useEffect(() => {
    const onBeforePrint = () => void loadEveryImage(0);
    window.addEventListener("beforeprint", onBeforePrint);
    return () => window.removeEventListener("beforeprint", onBeforePrint);
  }, []);

  const print = async () => {
    setPreparing(true);
    try {
      await loadEveryImage(8000);
    } finally {
      setPreparing(false);
    }
    window.print();
  };

  const look = cn(
    "inline-flex h-12 items-center justify-center gap-2.5 rounded-full bg-gold px-6 text-[15px] font-semibold text-navy-night shadow-[0_6px_18px_-6px_hsl(var(--uudam-gold)/0.9)] transition-colors hover:bg-[hsl(41_88%_55%)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-70",
    className,
  );
  const Icon = preparing ? Loader2 : FileDown;
  const inside = (
    <>
      <Icon className={cn("h-5 w-5", preparing && "animate-spin")} aria-hidden="true" />
      {preparing ? "Бэлтгэж байна…" : "Хөтөлбөр татах"}
    </>
  );
  return href
    ? <a href={href} target="_blank" rel="noreferrer" data-print="hide" onClick={() => track("brochure_download", { tripId })} className={look}>{inside}</a>
    : <button type="button" onClick={print} disabled={preparing} data-print="hide" className={look}>{inside}</button>;
}
