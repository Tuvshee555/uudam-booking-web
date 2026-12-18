import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";

/** «Бүх аялал»: the same Excel file customers download from the trips page. */
export function DownloadAllTripsButton() {
  return (
    <Button asChild variant="outline">
      <a href="/api/departures/schedule" download>
        <Download />
        Бүх аялал татах (Excel)
      </a>
    </Button>
  );
}
