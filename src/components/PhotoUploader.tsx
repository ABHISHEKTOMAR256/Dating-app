"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { photoProxyUrl } from "@/lib/server/sanitize";
import type { ProfilePhoto } from "@/lib/types";

async function compressImageForUpload(file: File): Promise<File> {
  if (typeof window === "undefined" || file.size <= 350 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1200;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(
            new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), {
              type: "image/jpeg",
            })
          );
        },
        "image/jpeg",
        0.82
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export function PhotoUploader({
  photos,
  onChange,
  maxPhotos = 6,
}: {
  photos: ProfilePhoto[];
  onChange: (next: ProfilePhoto[]) => void;
  maxPhotos?: number;
}) {
  const { apiFetch } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;

    const remaining = maxPhotos - photos.length;
    if (remaining <= 0) {
      setError(`You can upload up to ${maxPhotos} photographs.`);
      return;
    }

    setUploading(true);
    setError(null);
    const nextPhotos = [...photos];

    try {
      for (const rawFile of files.slice(0, remaining)) {
        const preparedFile = await compressImageForUpload(rawFile);
        const formData = new FormData();
        formData.append("file", preparedFile);
        const res = await apiFetch("/api/media", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to upload photograph.");
        }
        nextPhotos.push({
          ...data.photo,
          order: nextPhotos.length,
        });
      }
      onChange(nextPhotos.map((p, idx) => ({ ...p, order: idx })));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not upload photograph."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (photo: ProfilePhoto) => {
    const filtered = photos
      .filter((p) => p.id !== photo.id)
      .map((p, idx) => ({ ...p, order: idx }));
    onChange(filtered);

    await apiFetch(
      `/api/media?path=${encodeURIComponent(photo.storagePath)}`,
      { method: "DELETE" }
    ).catch(() => {});
  };

  const movePhoto = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= photos.length) return;
    const copy = [...photos];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onChange(copy.map((p, idx) => ({ ...p, order: idx })));
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((photo, index) => (
          <div
            key={photo.id}
            className="group relative aspect-[4/5] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-lavender)]/30"
          >
            <img
              src={photoProxyUrl(photo.storagePath)}
              alt={`Profile photo ${index + 1}`}
              className="h-full w-full object-cover"
            />
            {index === 0 && (
              <span className="absolute left-2 top-2 rounded-full bg-[var(--accent-burgundy)] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                Primary
              </span>
            )}
            <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-1 rounded-xl bg-black/55 p-1 backdrop-blur-sm">
              <div className="flex gap-1">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => movePhoto(index, -1)}
                  className="rounded-lg p-1 text-white/90 hover:bg-white/20 disabled:opacity-30"
                  title="Move earlier"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={index === photos.length - 1}
                  onClick={() => movePhoto(index, 1)}
                  className="rounded-lg p-1 text-white/90 hover:bg-white/20 disabled:opacity-30"
                  title="Move later"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(photo)}
                className="rounded-lg p-1 text-rose-300 hover:bg-rose-500/30"
                title="Remove photo"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}

        {photos.length < maxPhotos && (
          <label className="flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 text-center transition hover:border-[var(--accent-burgundy)] hover:bg-[var(--bg-soft-pink)]/25">
            {uploading ? (
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-burgundy)]" />
            ) : (
              <ImagePlus className="h-6 w-6 text-[var(--accent-burgundy)]" />
            )}
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              {uploading ? "Uploading..." : "Add Photograph"}
            </span>
            <span className="text-[10px] text-[var(--text-muted)]">
              {photos.length}/{maxPhotos} · Max 5MB
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              disabled={uploading}
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        )}
      </div>

      {error && (
        <p className="rounded-xl bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
