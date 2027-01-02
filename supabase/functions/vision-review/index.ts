import { visionHandler } from "../_shared/vision-review.ts";

Deno.serve(visionHandler({
  mistralKey: Deno.env.get("MISTRAL_API_KEY")?.trim(),
  zaiKey: Deno.env.get("ZAI_API_KEY")?.trim(),
  send: fetch,
  async user(jwt) {
    const res = await fetch(Deno.env.get("SUPABASE_URL") + "/auth/v1/user", {
      headers: { apikey: Deno.env.get("SUPABASE_ANON_KEY")!, authorization: "Bearer " + jwt },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return;
    const user = await res.json();
    return user.is_anonymous ? undefined : user.id;
  },
}));
