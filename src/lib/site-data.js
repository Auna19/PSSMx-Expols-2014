import { unstable_cache } from 'next/cache';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { isSupabaseServerConfigured } from './supabase/server';
import { createAdminClient } from './supabase/admin';
import { DEFAULT_GALLERY_ITEMS, DEFAULT_SITE_CONTENT } from './constants';

function createPublicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    'placeholder-key';

  return createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function fetchPublicSiteData() {
  const fallback = {
    configured: false,
    content: DEFAULT_SITE_CONTENT,
    gallery: DEFAULT_GALLERY_ITEMS,
    stats: {
      registered_members: 0,
      total_approved_contributions: 0,
      current_available_balance: 0,
      community_activities: 0,
      years_of_friendship: Math.max(1, new Date().getFullYear() - 2014),
    },
  };

  if (!isSupabaseServerConfigured()) {
    return fallback;
  }

  try {
    const supabase = createPublicClient();
    const admin = process.env.SUPABASE_SERVICE_ROLE_KEY ? createAdminClient() : supabase;
    const [settingsRes, galleryRes, statsRes] = await Promise.all([
      supabase.from('site_settings').select('key, value'),
      supabase
        .from('gallery')
        .select('id, title, caption, image_url, is_featured, display_order, gallery_categories(name, slug)')
        .order('display_order', { ascending: true }),
      admin.rpc('get_public_stats'),
    ]);

    const content = { ...DEFAULT_SITE_CONTENT };
    if (settingsRes.data?.length) {
      for (const row of settingsRes.data) {
        if (row.key && row.value) {
          content[row.key] = { ...content[row.key], ...row.value };
        }
      }
    }

    const gallery = galleryRes.data?.length
      ? galleryRes.data.map((g) => ({
          id: g.id,
          title: g.title,
          caption: g.caption,
          image_url: g.image_url,
          is_featured: g.is_featured,
          category_name: g.gallery_categories?.name || 'Other Memories',
          category_slug: g.gallery_categories?.slug || 'other-memories',
        }))
      : DEFAULT_GALLERY_ITEMS;

    const baseStats = statsRes.data || fallback.stats;
    const stats = {
      ...baseStats,
      current_available_balance:
        baseStats.current_available_balance ??
        baseStats.total_approved_contributions ??
        0,
    };

    return {
      configured: true,
      content,
      gallery,
      stats,
    };
  } catch {
    return fallback;
  }
}

export const getPublicSiteData = unstable_cache(
  fetchPublicSiteData,
  ['public-site-data'],
  { revalidate: 30, tags: ['public-site-data'] }
);
