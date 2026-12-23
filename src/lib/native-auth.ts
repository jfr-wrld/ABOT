/**
 * In the Android app Google refuses to sign in inside the WebView, so sign-in opens in the
 * system browser (a Custom Tab) and Google returns to the app through this deep link
 * (AndroidManifest.xml). It must be listed under Redirect URLs in Supabase.
 */
export const NATIVE_REDIRECT = "app.abot.gym://auth/callback";

export function parseNativeCallback(url: string) {
  if (url.split(/[?#]/, 1)[0] !== NATIVE_REDIRECT) return null;
  const params = new URL(url).searchParams;
  if (params.has("error") || params.has("error_description")) return { code: null };
  const codes = params.getAll("code");
  if (codes.length !== 1 || !codes[0].trim()) return null;
  return { code: codes[0] };
}
