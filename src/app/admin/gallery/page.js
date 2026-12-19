'use client';

import { useEffect, useState } from 'react';
import { Star, Trash2, Upload } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { validateUploadFile } from '@/lib/constants';
import { compressImageIfNeeded } from '@/lib/image-compress';
import UploadInfoHint from '@/components/ui/UploadInfoHint';
import { useToast } from '@/components/ui/ToastProvider';
import ConfirmModal from '@/components/ui/ConfirmModal';

export default function AdminGalleryPage() {
  const { profile } = useProfile();
  const toast = useToast();
  const [categories, setCategories] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [selectedCat, setSelectedCat] = useState('');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [files, setFiles] = useState([]);
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const [catRes, galRes] = await Promise.all([
      supabase.from('gallery_categories').select('*').order('display_order'),
      supabase
        .from('gallery')
        .select('*, category:gallery_categories(name)')
        .order('display_order', { ascending: true }),
    ]);
    setCategories(catRes.data || []);
    if (catRes.data?.length && !selectedCat) setSelectedCat(catRes.data[0].id);
    setPhotos(galRes.data || []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!files.length) return;
    setUploading(true);
    const supabase = createClient();

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const path = `${Date.now()}-${i}-${f.name}`;
      const { error: upErr } = await supabase.storage.from('gallery').upload(path, f);
      if (!upErr) {
        const { data: pub } = supabase.storage.from('gallery').getPublicUrl(path);
        await supabase.from('gallery').insert({
          category_id: selectedCat || null,
          title: title.trim() || f.name.replace(/\.[^/.]+$/, ''),
          caption: caption.trim() || null,
          image_url: pub.publicUrl,
          is_featured: true,
          display_order: photos.length + i + 1,
          uploaded_by: profile?.id,
        });
      }
    }

    setFiles([]);
    setTitle('');
    setCaption('');
    setUploading(false);
    toast.success('Photos uploaded to gallery.');
    await load();
  };

  const toggleFeatured = async (item) => {
    const supabase = createClient();
    await supabase.from('gallery').update({ is_featured: !item.is_featured }).eq('id', item.id);
    toast.success(!item.is_featured ? 'Photo featured on landing page.' : 'Removed from featured.');
    await load();
  };

  const deletePhoto = async () => {
    if (!deleteTarget) return;
    const supabase = createClient();
    await supabase.from('gallery').delete().eq('id', deleteTarget.id);
    setDeleteTarget(null);
    toast.info('Photo removed from gallery.');
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Gallery Management</h1>
        <p className="text-xs text-slate-500">
          Upload multiple photographs, organize albums, edit captions, and feature photos on the landing page.
        </p>
      </div>

      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
      >
        <h2 className="text-sm font-bold text-navy-900">Upload Photographs</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Album / Category</label>
            <select
              value={selectedCat}
              onChange={(e) => setSelectedCat(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Defaults to file name"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Caption</label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Short memory caption..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-100">
              <Upload className="h-4 w-4" />
              <span>
                {files.length > 0 ? `${files.length} file(s) selected` : 'Select Multiple Photos'}
              </span>
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={async (e) => {
                  const chosen = Array.from(e.target.files || []);
                  const valid = [];
                  for (const raw of chosen) {
                    const f = await compressImageIfNeeded(raw, 285);
                    const check = validateUploadFile(f, f.name);
                    if (!check.valid) {
                      setUploadError(check.error);
                      e.target.value = '';
                      return;
                    }
                    valid.push(f);
                  }
                  setUploadError('');
                  setFiles(valid);
                }}
                className="hidden"
              />
            </label>
            <UploadInfoHint text="Images are automatically resized to 250 KB – 300 KB (max 300 KB). Accepted: JPG or PNG." />
          </div>
          <button
            type="submit"
            disabled={uploading || !files.length}
            className="rounded-xl bg-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
          >
            {uploading ? 'Uploading...' : 'Upload to Gallery'}
          </button>
        </div>
        {uploadError && (
          <p className="text-xs font-semibold text-rose-600">{uploadError}</p>
        )}
      </form>

      {/* Existing Photos */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((p) => (
          <div key={p.id} className="motion-card group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm hover:border-gold-400/60 hover:shadow-md">
            <div className="h-48 w-full overflow-hidden bg-slate-100">
              <img
                src={p.image_url}
                alt={p.title}
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
              />
            </div>
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase text-gold-600">
                    {p.category?.name || 'Memories'}
                  </span>
                  <h3 className="break-words [overflow-wrap:anywhere] text-sm font-bold text-navy-900">
                    {p.title}
                  </h3>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleFeatured(p)}
                    className={`rounded-lg p-1.5 ${
                      p.is_featured ? 'bg-gold-100 text-gold-600' : 'bg-slate-100 text-slate-400'
                    }`}
                    title="Feature on Landing Page"
                  >
                    <Star className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(p)}
                    className="rounded-lg bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                    title="Delete Photo"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {p.caption && (
                <p className="mt-1 break-words [overflow-wrap:anywhere] text-xs text-slate-500">
                  {p.caption}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Photo?"
        message={`Are you sure you want to delete "${deleteTarget?.title || 'this photo'}" from the gallery?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={deletePhoto}
      />
    </div>
  );
}
