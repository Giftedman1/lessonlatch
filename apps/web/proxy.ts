import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@lessonlatch/database";
import { supabaseConfig } from "./lib/config";

export async function proxy(request: NextRequest) {
  const config = supabaseConfig();
  if (!config) return NextResponse.next({ request });
  let response = NextResponse.next({ request });
  const supabase = createServerClient<Database>(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values, headers) {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of values)
          response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {}))
          response.headers.set(name, value);
        response.headers.set("Cache-Control", "private, no-store");
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: [
    "/account/:path*",
    "/sign-in/:path*",
    "/admin",
    "/educator/:path*",
    "/register",
    "/courses/:path*",
    "/api/v1/content/:path*",
    "/api/v1/purchase-quotes",
    "/api/v1/purchases/:path*",
    "/api/v1/receipts/:path*",
    "/api/v1/me/:path*",
  ],
};
