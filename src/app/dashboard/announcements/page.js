'use client';

import { useEffect, useState } from 'react';
import { Megaphone, Pin, Plus, Trash2, X } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { formatDateTime } from '@/lib/formatters';
import StatusBadge from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import ConfirmModal from '@/components/ui/ConfirmModal';

export default function AnnouncementsPage() {
  const { profile, role } = useProfile();
  const toast = useToast();
  const isAdmin = ['super_admin', 'admin'].includes(role);
  const [items, setItems] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState('normal');
  const [isPinned, setIsPinned] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const { data } = await supabase
      .from('announcements')
      .select('*, author:profiles!author_id(first_name, last_name)')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });
    setItems(data || []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    const supabase = createClient();
    const { error: insErr } = await supabase.from('announcements').insert({
      title: title.trim(),
      content: content.trim(),
      priority,
      is_pinned: isPinned,
      author_id: profile?.id,
    });

    if (!insErr) {
      fetch('/api/push/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'announcement',
          title: title.trim(),
          message: content.trim(),
        }),
      }).catch(() => {});
    }

    setTitle('');
    setContent('');
    setModalOpen(false);
    toast.success('Announcement published.');
    await load();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const supabase = createClient();
    await supabase.from('announcements').delete().eq('id', deleteTarget.id);
    setDeleteTarget(null);
    toast.info('Announcement deleted.');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Community Announcements</h1>
          <p className="text-xs text-slate-500">
            Official updates, circulars, and notices from the 2014 Set Executive Committee.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-navy-800"
          >
            <Plus className="h-4 w-4" />
            <span>Post Announcement</span>
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
          No announcements have been posted yet.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((ann) => (
            <div
              key={ann.id}
              className={`motion-card rounded-2xl border bg-white p-6 shadow-sm hover:shadow-md ${
                ann.is_pinned ? 'border-gold-400 ring-1 ring-gold-400/30' : 'border-slate-200 hover:border-gold-400/60'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Megaphone className="h-5 w-5 text-navy-900" />
                  <h2 className="text-base font-bold text-navy-900">{ann.title}</h2>
                  {ann.is_pinned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gold-100 px-2 py-0.5 text-[10px] font-bold text-gold-600">
                      <Pin className="h-3 w-3" /> Pinned
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status={ann.priority === 'urgent' ? 'rejected' : ann.priority === 'important' ? 'pending' : 'cleared'}
                    label={ann.priority}
                  />
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(ann)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">
                {ann.content}
              </p>
              <p className="mt-4 text-[11px] text-slate-400">
                Posted {formatDateTime(ann.created_at)}
                {ann.author ? ` by ${ann.author.first_name} ${ann.author.last_name}` : ''}
              </p>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">New Announcement</h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 2026 Annual Reunion Notice"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
                >
                  <option value="normal">Normal</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Content *</label>
                <textarea
                  rows={4}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write the announcement details for all members..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                />
                <span>Pin this announcement to the top</span>
              </label>
              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  className="rounded-xl bg-navy-900 px-6 py-2.5 text-xs font-bold text-white hover:bg-navy-800"
                >
                  Publish Announcement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Announcement?"
        message={`Are you sure you want to delete "${deleteTarget?.title || 'this announcement'}"?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
