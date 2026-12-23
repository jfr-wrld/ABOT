import { loadEnvConfig } from "@next/env";
import path from "node:path";

loadEnvConfig(path.resolve(__dirname, ".."));

export const testSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null;
export const testSupabaseConfigured = Boolean(
  testSupabaseUrl && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim(),
);
