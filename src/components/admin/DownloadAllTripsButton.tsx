"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { api, apiErrorMessage } from "@/lib/api";

/** «Бүх аялал»: every departure date as an Excel file. Fetched with the staff token, then saved by the browser. */
export function DownloadAllTripsButton() {
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const response = await api.get<Blob>("/admin/departures-export", { responseType: "blob" });
      const name = /filename="([^"]+)"/.exec(String(response.headers["content-disposition"] ?? ""))?.[1] ?? "buh-ayalal.xlsx";
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (error) {
      toast.error(apiErrorMessage(error, "Файл татаж чадсангүй"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="outline" onClick={download} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <Download />}
      Бүх аялал татах (Excel)
    </Button>
  );
}
