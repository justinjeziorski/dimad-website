import { randomUUID } from "crypto";
import { getStorage } from "firebase-admin/storage";
import { getAdminApp } from "@/lib/firebase/admin";

const STORAGE_BUCKET = process.env.FIREBASE_STORAGE_BUCKET?.trim() || "dimad-b463c.firebasestorage.app";

export function blogCoverObjectPath(filename: string) {
  return `blog-covers/${filename}`;
}

export function blogCoverDownloadUrl(objectPath: string, token: string) {
  return (
    "https://firebasestorage.googleapis.com/v0/b/" +
    STORAGE_BUCKET +
    "/o/" +
    encodeURIComponent(objectPath) +
    "?alt=media&token=" +
    encodeURIComponent(token)
  );
}

export async function uploadBlogCover(bytes: Buffer, filename: string, mime: string) {
  const objectPath = blogCoverObjectPath(filename);
  const token = randomUUID();
  const file = getStorage(getAdminApp()).bucket(STORAGE_BUCKET).file(objectPath);
  await file.save(bytes, {
    resumable: false,
    metadata: {
      contentType: mime,
      cacheControl: "public, max-age=31536000",
      metadata: {
        firebaseStorageDownloadTokens: token
      }
    }
  });
  return blogCoverDownloadUrl(objectPath, token);
}
