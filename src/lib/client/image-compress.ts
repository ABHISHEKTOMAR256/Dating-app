"use client";

/**
 * Compresses and downscales an uploaded image file progressively on the client
 * so large mobile/DSLR photos (5MB–25MB) fit cleanly under serverless upload
 * and Firestore fallback storage limits without blocking users.
 */
export async function compressImageForUpload(
  file: File,
  targetBytes = 600 * 1024
): Promise<File> {
  if (typeof window === "undefined") {
    return file;
  }

  const normalizedType = file.type.split(";")[0].trim().toLowerCase();
  const isAlreadySmallRaster =
    ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/avif"].includes(
      normalizedType
    ) && file.size <= 350 * 1024;

  if (isAlreadySmallRaster) {
    return file;
  }

  const encodeAttempt = (
    img: HTMLImageElement,
    maxDim: number,
    quality: number
  ): Promise<Blob | null> =>
    new Promise((resolve) => {
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;
      if (!width || !height) {
        resolve(null);
        return;
      }

      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.max(1, Math.round((height * maxDim) / width));
          width = maxDim;
        } else {
          width = Math.max(1, Math.round((width * maxDim) / height));
          height = maxDim;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(resolve, "image/jpeg", quality);
    });

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = async () => {
      try {
        const steps: Array<[number, number]> = [
          [1280, 0.82],
          [1080, 0.72],
          [900, 0.62],
          [720, 0.55],
        ];

        let bestBlob: Blob | null = null;
        for (const [dim, quality] of steps) {
          const blob = await encodeAttempt(img, dim, quality);
          if (!blob) continue;
          bestBlob = blob;
          if (blob.size <= targetBytes) break;
        }

        if (!bestBlob) {
          resolve(file);
          return;
        }

        const safeName = file.name.replace(/\.[^.]+$/, "") || "photo";
        resolve(
          new File([bestBlob], `${safeName}.jpg`, {
            type: "image/jpeg",
          })
        );
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}
