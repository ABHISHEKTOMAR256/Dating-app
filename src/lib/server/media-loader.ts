import { getAdminDb, getAdminStorage } from "@/lib/firebase/admin";

export function mediaDocIdFromPath(storagePath: string): string {
  return Buffer.from(storagePath, "utf8").toString("base64url");
}

export async function isGcsBucketReady(): Promise<boolean> {
  try {
    const bucket = getAdminStorage().bucket();
    const [exists] = await bucket.exists();
    return exists;
  } catch {
    return false;
  }
}

export interface StoredMediaPayload {
  buffer: Buffer;
  contentType: string;
}

/**
 * Loads stored user or chat media from Cloud Storage when available,
 * falling back to the Firestore `media_objects` document store.
 */
export async function loadStoredMedia(
  storagePath: string
): Promise<StoredMediaPayload | null> {
  if (await isGcsBucketReady()) {
    try {
      const bucket = getAdminStorage().bucket();
      const file = bucket.file(storagePath);
      const [exists] = await file.exists();
      if (exists) {
        const [metadata] = await file.getMetadata();
        const [buffer] = await file.download();
        return {
          buffer,
          contentType: metadata.contentType || "application/octet-stream",
        };
      }
    } catch {
      // Fall back to Firestore media_objects if Storage download fails
    }
  }

  const db = getAdminDb();
  const mediaSnap = await db
    .collection("media_objects")
    .doc(mediaDocIdFromPath(storagePath))
    .get();

  if (!mediaSnap.exists) {
    return null;
  }

  const mediaData = mediaSnap.data() as {
    contentType?: string;
    dataBase64?: string;
  };

  if (!mediaData.dataBase64) {
    return null;
  }

  return {
    buffer: Buffer.from(mediaData.dataBase64, "base64"),
    contentType: mediaData.contentType || "image/jpeg",
  };
}
