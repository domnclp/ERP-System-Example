import { createClient } from "@/lib/supabase/server";

const filePath = /^(photos|receipts)\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/;

export async function GET(_request: Request, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path.join("/");
  if (!filePath.test(path)) return new Response(null, { status: 404 });

  const db = await createClient();
  const { data, error } = await db.storage.from("maintenance").download(path);
  if (error || !data) return new Response(null, { status: 404 });

  const extension = path.split(".").at(-1);
  const type = extension === "pdf" ? "application/pdf" : extension === "jpg" ? "image/jpeg" : `image/${extension}`;
  return new Response(data, {
    headers: {
      "Content-Type": type, "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store", "Content-Security-Policy": "sandbox",
    },
  });
}
