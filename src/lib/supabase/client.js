import { createBrowserClient } from '@supabase/ssr';

function getSupabaseKey() {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  );
}

export function isSupabaseConfigured() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = getSupabaseKey();
  return Boolean(url && key && !url.includes('your-project-id'));
}

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
  const key = getSupabaseKey() || 'placeholder-key';
  return createBrowserClient(url, key);
}
