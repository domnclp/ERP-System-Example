import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Everything except static files, images and the face terminal's push (/iclock, no sign-in).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|iclock/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
