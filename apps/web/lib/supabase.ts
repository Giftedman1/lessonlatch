import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@lessonlatch/database";
import { supabaseConfig } from "./config";

export async function serverSupabase() {
  const config = supabaseConfig();
  if (!config) return null;
  const jar = await cookies();
  return createServerClient<Database>(config.url, config.key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        try {
          for (const { name, value, options } of values)
            jar.set(name, value, options);
        } catch {
          // Server Components read cookies; the proxy refreshes them.
        }
      },
    },
  });
}
