import { fileExtensions, fileSizeLimit } from "@/lib/maintenance";
import { createClient } from "@/lib/supabase/client";

// Uploads a movement's photo into the recorder's own folder (Storage RLS checks it).
export async function uploadPhoto(file: File) {
  const extension = fileExtensions[file.type as keyof typeof fileExtensions];
  if (!extension || !file.size || file.size > fileSizeLimit) throw new Error("Choose a JPG, PNG, WebP or PDF of 6 MB or less.");
  const db = createClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) throw new Error("Sign in again before uploading a file.");
  const path = `movements/${user.id}/${crypto.randomUUID()}.${extension}`;
  const { error: failed } = await db.storage.from("inventory").upload(path, file, { contentType: file.type });
  if (failed) throw new Error("Couldn't upload the photo. Try again.");
  return path;
}
