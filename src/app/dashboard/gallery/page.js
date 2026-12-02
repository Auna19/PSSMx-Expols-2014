'use client';

import { useEffect, useState } from 'react';
import GallerySection from '@/components/public/GallerySection';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { DEFAULT_GALLERY_ITEMS } from '@/lib/constants';

export default function MemberGalleryPage() {
  const [items, setItems] = useState(DEFAULT_GALLERY_ITEMS);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const load = async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from('gallery')
        .select('id, title, caption, image_url, is_featured, gallery_categories(name, slug)')
        .order('display_order', { ascending: true });
      if (data?.length) {
        setItems(
          data.map((g) => ({
            ...g,
            category_name: g.gallery_categories?.name || 'Other Memories',
            category_slug: g.gallery_categories?.slug || 'other-memories',
          }))
        );
      }
    };
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Alumni &amp; School Gallery</h1>
        <p className="text-xs text-slate-500">
          Explore memories from PSS Minna, passing out parade, and alumni reunions.
        </p>
      </div>
      <GallerySection items={items} />
    </div>
  );
}
