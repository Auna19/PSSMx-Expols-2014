'use client';

import { useEffect, useState } from 'react';
import { Download, FileText, Plus, Trash2, Upload, X } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { DOCUMENT_CATEGORIES } from '@/lib/constants';
import { compressImageIfNeeded } from '@/lib/image-compress';
import { formatDate } from '@/lib/formatters';
import { useToast } from '@/components/ui/ToastProvider';
import ConfirmModal from '@/components/ui/ConfirmModal';

export default function DocumentsPage() {
  const { profile, role } = useProfile();
  const toast = useToast();
  const isAdmin = ['super_admin', 'admin'].includes(role);
  const [docs, setDocs] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(DOCUMENT_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadDocs = async () => {
    if (!isSupabaseConfigured()) return;
    try {
      const res = await fetch('/api/documents', { cache: 'no-store' });
      const json = await res.json();
      if (res.ok) {
        setDocs(json.documents || []);
      }
    } catch {
      setDocs([]);
    }
  };

  useEffect(() => {
    loadDocs();
  }, []);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file || !title.trim() || !profile?.id) return;
    setUploading(true);

    const supabase = createClient();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${profile.id}/${Date.now()}-${safeName}`;
    const { error: upErr } = await supabase.storage.from('documents').upload(path, file);

    if (upErr) {
      toast.error(upErr.message || 'Failed to upload document.');
      setUploading(false);
      return;
    }

    const { error: insErr } = await supabase.from('documents').insert({
      title: title.trim(),
      category,
      description: description.trim() || null,
      file_url: path,
      file_name: file.name,
      file_size: file.size,
      uploaded_by: profile.id,
    });
    if (insErr) {
      toast.error(insErr.message || 'Document uploaded but metadata save failed.');
      setUploading(false);
      return;
    }
    await loadDocs();
    toast.success('Document shared successfully.');
    setModalOpen(false);
    setTitle('');
    setDescription('');
    setFile(null);
    setUploading(false);
  };

  const handleDownload = async (doc) => {
    const supabase = createClient();
    const { data } = await supabase.storage
      .from('documents')
      .createSignedUrl(doc.file_url, 60, { download: doc.file_name || true });
    if (data?.signedUrl) {
      toast.info(`Opening ${doc.file_name} for download...`);
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } else {
      toast.error('Could not generate download link.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const supabase = createClient();
    const { error: delErr } = await supabase.from('documents').delete().eq('id', deleteTarget.id);
    if (delErr) {
      toast.error(delErr.message || 'Could not delete document.');
      return;
    }
    if (deleteTarget.file_url) {
      await supabase.storage.from('documents').remove([deleteTarget.file_url]);
    }
    setDeleteTarget(null);
    toast.info('Document removed.');
    await loadDocs();
  };

  const filtered =
    categoryFilter === 'All' ? docs : docs.filter((d) => d.category === categoryFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Document Sharing</h1>
          <p className="text-xs text-slate-500">
            Meeting minutes, event invitations, constitution, and official community resources.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-navy-800"
        >
          <Plus className="h-4 w-4" />
          <span>Share Document</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {['All', ...DOCUMENT_CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              categoryFilter === cat
                ? 'bg-navy-900 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
          No documents shared in this category yet.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              className="motion-card flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-gold-400/60 hover:shadow-md"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-md bg-gold-100 px-2 py-0.5 text-[11px] font-semibold text-gold-600">
                    {doc.category}
                  </span>
                  {(isAdmin || doc.uploaded_by === profile?.id) && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(doc)}
                      className="text-slate-400 hover:text-rose-600"
                      title="Delete Document"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <div className="mt-3 flex items-start gap-3">
                  <div className="shrink-0 rounded-xl bg-navy-900/5 p-2.5 text-navy-900">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words [overflow-wrap:anywhere] text-sm font-bold text-navy-900">
                      {doc.title}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Uploaded {formatDate(doc.created_at)} by {doc.uploader?.first_name}{' '}
                      {doc.uploader?.last_name}
                    </p>
                  </div>
                </div>
                {doc.description && (
                  <p className="mt-3 break-words [overflow-wrap:anywhere] text-xs text-slate-600 line-clamp-2">
                    {doc.description}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleDownload(doc)}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Download ({doc.file_name})</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">Upload Shared Document</h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleUpload} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Q3 General Meeting Minutes"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
                >
                  {DOCUMENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief summary of the document..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <label className="flex cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl border-2 border-dashed border-slate-300 p-4 text-xs font-semibold text-navy-900">
                <Upload className="h-4 w-4 shrink-0" />
                <span className="truncate">{file ? file.name : 'Select PDF, Office Doc, or Image (max 5 MB)'}</span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,image/*"
                  required
                  onChange={async (e) => {
                    const raw = e.target.files?.[0];
                    if (!raw) {
                      setFile(null);
                      return;
                    }
                    const ext = String(raw.name.split('.').pop() || '').toLowerCase();
                    const mime = String(raw.type || '').toLowerCase();
                    const allowedExts = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'jpg', 'jpeg', 'png', 'webp'];
                    if (mime === 'image/svg+xml' || mime === 'text/html' || !allowedExts.includes(ext)) {
                      toast.error('Unsupported file type. Upload a PDF, Office document, TXT, or JPG/PNG/WebP image.');
                      e.target.value = '';
                      setFile(null);
                      return;
                    }
                    const processed = raw.type?.startsWith('image/')
                      ? await compressImageIfNeeded(raw, 285)
                      : raw;
                    const maxBytes = processed.type?.startsWith('image/')
                      ? 300 * 1024
                      : 5 * 1024 * 1024;
                    if (processed.size > maxBytes) {
                      toast.error(
                        processed.type?.startsWith('image/')
                          ? 'Image must be 300 KB or smaller after compression.'
                          : 'Document must be 5 MB or smaller.'
                      );
                      e.target.value = '';
                      setFile(null);
                      return;
                    }
                    setFile(processed);
                  }}
                  className="hidden"
                />
              </label>
              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-xl bg-navy-900 px-6 py-2.5 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  {uploading ? 'Uploading...' : 'Upload Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Document?"
        message={`Are you sure you want to delete "${deleteTarget?.title || 'this document'}"?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
