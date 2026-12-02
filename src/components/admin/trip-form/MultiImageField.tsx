"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Loader2, Plus, Upload, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isAllowedImageHost } from "@/lib/imageHosts";
import { mediaUrl } from "@/lib/mediaHost";
import { extractUrl } from "@/lib/media";
import { uploadErrorMessage, useCloudinaryUpload } from "./useCloudinaryUpload";

/** A list of image or video URLs — extra trip photos, or extra clips. */
export default function MultiImageField({
  label,
  values,
  onChange,
  resourceType = "image",
}: {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  resourceType?: "image" | "video";
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const { upload, uploading } = useCloudinaryUpload();

  function addUrl() {
    if (!draft.trim()) return;
    // Only the link itself — a label typed around it plays as nothing.
    const url = extractUrl(draft);
    if (!url) {
      toast.error("Холбоос олдсонгүй. https://-ээр эхэлсэн холбоос оруулна уу.");
      return;
    }
    if (resourceType === "image" && !isAllowedImageHost(url)) {
      toast.error('Энэ домэйноос зураг харагдахгүй. "Байршуулах" товчоор оруулна уу.');
      return;
    }
    onChange([...values, url]);
    setDraft("");
  }

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    try {
      const uploaded = await Promise.all(
        Array.from(files).map((file) => upload(file, resourceType)),
      );
      onChange([...values, ...uploaded]);
    } catch (err) {
      toast.error(uploadErrorMessage(err));
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div>
      <Label>{label}</Label>
      {values.length > 0 && <span className="ml-2 text-xs text-muted-foreground">{values.length} ширхэг</span>}

      <div className="mt-1.5 flex gap-2">
        <Input
          aria-label={`${label} холбоос`}
          value={draft}
          placeholder="Холбоос буулгах (https://…)"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addUrl();
            }
          }}
        />
        <button
          type="button"
          onClick={addUrl}
          aria-label={`${label}: холбоос нэмэх`}
          title="Буулгасан холбоосыг нэмэх"
          disabled={!draft.trim()}
          className="flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-input bg-background px-3 text-sm font-medium hover:bg-secondary disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">Нэмэх</span>
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          aria-label={`${label}: файл сонгож байршуулах`}
          title="Компьютер эсвэл утаснаасаа файл сонгох (олныг зэрэг сонгож болно)"
          className="flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-input bg-background px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50"
        >
          {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{uploading ? "Байршуулж байна…" : "Файл сонгох"}</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept={resourceType === "video" ? "video/*" : "image/*"}
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {values.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {values.map((value, index) => (
            <div key={`${value}-${index}`} className="relative h-20 w-32 shrink-0 overflow-hidden rounded-lg border border-border bg-secondary">
              {resourceType === "image" ? (
                isAllowedImageHost(value) ? (
                  <Image src={value} alt="" fill sizes="128px" className="object-cover" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={value} alt="" className="h-full w-full object-cover" />
                )
              ) : (
                // #t=0.1 forces a frame to paint as a poster — otherwise this
                // is a black box that reads as "no preview", not a video.
                <video src={`${mediaUrl(value)}#t=0.1`} preload="metadata" className="h-full w-full object-cover" muted />
              )}
              <button
                type="button"
                onClick={() => onChange(values.filter((_, i) => i !== index))}
                className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
                aria-label="Хасах"
                title="Хасах"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
