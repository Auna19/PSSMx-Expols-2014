'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCheck,
  FileText,
  Hash,
  Paperclip,
  Plus,
  Reply,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { formatDateTime } from '@/lib/formatters';
import { validateUploadFile } from '@/lib/constants';
import UploadInfoHint from '@/components/ui/UploadInfoHint';
import { useToast } from '@/components/ui/ToastProvider';
import ConfirmModal from '@/components/ui/ConfirmModal';

export default function CommunityChatPage() {
  const { profile, role } = useProfile();
  const toast = useToast();
  const isAdmin = ['super_admin', 'admin'].includes(role);

  const [groups, setGroups] = useState([]);
  const [activeGroup, setActiveGroup] = useState(null);
  const [messages, setMessages] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState({});
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [attachError, setAttachError] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sending, setSending] = useState(false);
  const [deleteMsgTarget, setDeleteMsgTarget] = useState(null);

  // Admin new group modal
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupType, setNewGroupType] = useState('custom');
  const [newGroupDesc, setNewGroupDesc] = useState('');

  const bottomRef = useRef(null);
  const channelRef = useRef(null);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();

    const loadGroups = async () => {
      const { data } = await supabase
        .from('chat_groups')
        .select('*')
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: true });
      const list = data || [];
      setGroups(list);
      if (list.length > 0 && !activeGroup) {
        setActiveGroup(list[0]);
      }
    };

    loadGroups();
  }, []);

  useEffect(() => {
    if (!activeGroup?.id || !profile?.id || !isSupabaseConfigured()) return;
    const supabase = createClient();

    const loadMessages = async () => {
      const { data } = await supabase
        .from('messages')
        .select(`
          *,
          sender:profiles!sender_id(id, first_name, last_name, avatar_url),
          attachments:message_attachments(*)
        `)
        .eq('group_id', activeGroup.id)
        .order('created_at', { ascending: true })
        .limit(150);
      setMessages(data || []);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);

      // Update read receipt
      await supabase.from('chat_group_members').upsert(
        {
          group_id: activeGroup.id,
          member_id: profile.id,
          last_read_at: new Date().toISOString(),
        },
        { onConflict: 'group_id,member_id' }
      );
    };

    loadMessages();

    const channel = supabase
      .channel(`chat-group-${activeGroup.id}`, {
        config: { presence: { key: profile.id } },
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `group_id=eq.${activeGroup.id}`,
        },
        () => {
          loadMessages();
        }
      )
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const online = Object.values(state)
          .flat()
          .map((u) => u.name);
        setOnlineUsers(Array.from(new Set(online)));
      })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload.profileId === profile.id) return;
        setTypingUsers((prev) => ({
          ...prev,
          [payload.profileId]: { name: payload.name, at: Date.now() },
        }));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            profileId: profile.id,
            name: `${profile.first_name} ${profile.last_name}`,
          });
        }
      });

    channelRef.current = channel;

    const typingCleanup = setInterval(() => {
      const now = Date.now();
      setTypingUsers((prev) => {
        const next = {};
        for (const [k, v] of Object.entries(prev)) {
          if (now - v.at < 3000) next[k] = v;
        }
        return next;
      });
    }, 1500);

    return () => {
      clearInterval(typingCleanup);
      supabase.removeChannel(channel);
    };
  }, [activeGroup?.id, profile?.id]);

  const handleTyping = () => {
    if (!channelRef.current || !profile) return;
    channelRef.current.send({
      type: 'broadcast',
      event: 'typing',
      payload: {
        profileId: profile.id,
        name: profile.first_name,
      },
    });
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if ((!text.trim() && !attachment) || !activeGroup?.id || !profile?.id) return;

    setSending(true);
    try {
      const supabase = createClient();
      const { data: msg, error } = await supabase
        .from('messages')
        .insert({
          group_id: activeGroup.id,
          sender_id: profile.id,
          content: text.trim() || null,
          reply_to_id: replyTo?.id || null,
        })
        .select('id')
        .single();

      if (!error && msg && attachment) {
        const ext = attachment.name.split('.').pop();
        const path = `${activeGroup.id}/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('chat-attachments')
          .upload(path, attachment);

        if (!upErr) {
          const { data: signed } = await supabase.storage
            .from('chat-attachments')
            .createSignedUrl(path, 60 * 60 * 24 * 365);

          await supabase.from('message_attachments').insert({
            message_id: msg.id,
            file_url: signed?.signedUrl || path,
            file_name: attachment.name,
            file_type: attachment.type || 'application/octet-stream',
            file_size: attachment.size,
          });
        }
      }

      if (!error && msg) {
        fetch('/api/push/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind: 'chat',
            group_id: activeGroup.id,
            message: text.trim() || (attachment ? `Shared ${attachment.name}` : 'New message'),
          }),
        }).catch(() => {});
      }

      setText('');
      setAttachment(null);
      setReplyTo(null);
    } catch {
      // handled gracefully
    }
    setSending(false);
  };

  const handleDeleteMessage = async () => {
    if (!deleteMsgTarget) return;
    const supabase = createClient();
    await supabase
      .from('messages')
      .update({ is_deleted: true, content: 'This message was removed by moderation.' })
      .eq('id', deleteMsgTarget.id);
    setDeleteMsgTarget(null);
    toast.info('Message removed.');
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    const supabase = createClient();
    const { data } = await supabase
      .from('chat_groups')
      .insert({
        name: newGroupName.trim(),
        description: newGroupDesc.trim(),
        group_type: newGroupType,
        created_by: profile?.id,
      })
      .select()
      .single();

    if (data) {
      setGroups((prev) => [...prev, data]);
      setActiveGroup(data);
      toast.success(`Channel "${data.name}" created.`);
    }
    setNewGroupName('');
    setNewGroupDesc('');
    setNewGroupOpen(false);
  };

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => (m.content || '').toLowerCase().includes(q));
  }, [messages, searchQuery]);

  const activeTypers = Object.values(typingUsers).map((t) => t.name);

  return (
    <div className="flex h-[calc(100vh-8.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:flex-row">
      {/* Left Sidebar: Groups */}
      <div className="w-full border-b border-slate-200 bg-slate-50/70 lg:w-72 lg:border-b-0 lg:border-r flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
          <h2 className="text-sm font-bold text-navy-900">Community Channels</h2>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setNewGroupOpen(true)}
              className="rounded-lg bg-navy-900 p-1.5 text-white hover:bg-navy-800"
              title="Create Group"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex gap-2 overflow-x-auto p-3 lg:flex-1 lg:flex-col lg:overflow-y-auto">
          {groups.map((g) => {
            const active = activeGroup?.id === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setActiveGroup(g)}
                className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs transition-colors ${
                  active
                    ? 'bg-navy-900 text-white font-semibold'
                    : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200/70'
                }`}
              >
                <Hash className={`h-4 w-4 shrink-0 ${active ? 'text-gold-400' : 'text-slate-400'}`} />
                <div className="min-w-0">
                  <p className="truncate">{g.name}</p>
                  <p className={`text-[10px] capitalize ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                    {g.group_type}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="hidden border-t border-slate-200 p-3 lg:block">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
            <Users className="h-3.5 w-3.5" />
            <span>{onlineUsers.length} Online Now</span>
          </div>
          {onlineUsers.length > 0 && (
            <p className="mt-1 truncate text-[10px] text-slate-500">{onlineUsers.join(', ')}</p>
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div>
            <h3 className="text-sm font-bold text-navy-900">
              {activeGroup?.name || 'Select a channel'}
            </h3>
            {activeGroup?.description && (
              <p className="text-[11px] text-slate-500">{activeGroup.description}</p>
            )}
          </div>
          <div className="relative w-48 sm:w-56">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search messages..."
              className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-navy-700"
            />
          </div>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/40">
          {visibleMessages.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              No messages yet. Start the conversation with your classmates!
            </div>
          ) : (
            visibleMessages.map((m) => {
              const isMe = m.sender_id === profile?.id;
              const parentMsg = m.reply_to_id
                ? messages.find((x) => x.id === m.reply_to_id)
                : null;

              return (
                <div
                  key={m.id}
                  className={`motion-fade-up flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`group relative max-w-[82%] rounded-2xl px-4 py-2.5 shadow-xs sm:max-w-[70%] ${
                      isMe
                        ? 'bg-navy-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    {!isMe && (
                      <p className="mb-1 text-[11px] font-bold text-gold-600">
                        {m.sender?.first_name} {m.sender?.last_name}
                      </p>
                    )}

                    {parentMsg && (
                      <div
                        className={`mb-2 rounded-lg border-l-2 px-2.5 py-1 text-[11px] ${
                          isMe
                            ? 'border-gold-400 bg-navy-800 text-slate-200'
                            : 'border-navy-700 bg-slate-100 text-slate-600'
                        }`}
                      >
                        <span className="font-semibold">{parentMsg.sender?.first_name}: </span>
                        <span className="line-clamp-1">{parentMsg.content || 'Attachment'}</span>
                      </div>
                    )}

                    {m.content && (
                      <p className={`text-xs leading-relaxed whitespace-pre-wrap ${m.is_deleted ? 'italic opacity-70' : ''}`}>
                        {m.content}
                      </p>
                    )}

                    {(m.attachments || []).map((att) => (
                      <div key={att.id} className="mt-2">
                        {att.file_type?.startsWith('image/') ? (
                          <img
                            src={att.file_url}
                            alt={att.file_name}
                            className="max-h-52 rounded-xl object-cover"
                          />
                        ) : (
                          <a
                            href={att.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 rounded-lg bg-black/10 px-3 py-1.5 text-xs underline"
                          >
                            <FileText className="h-4 w-4" />
                            <span>{att.file_name}</span>
                          </a>
                        )}
                      </div>
                    ))}

                    <div className="mt-1.5 flex items-center justify-end gap-2 text-[10px] opacity-70">
                      <span>{formatDateTime(m.created_at)}</span>
                      {isMe && <CheckCheck className="h-3 w-3 text-gold-400" />}
                    </div>

                    {/* Hover actions */}
                    {!m.is_deleted && (
                      <div className="absolute -top-3 right-2 hidden gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm group-hover:flex">
                        <button
                          type="button"
                          onClick={() => setReplyTo(m)}
                          className="rounded p-1 text-slate-600 hover:bg-slate-100"
                          title="Reply"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                        {(isMe || isAdmin) && (
                          <button
                            type="button"
                            onClick={() => setDeleteMsgTarget(m)}
                            className="rounded p-1 text-rose-600 hover:bg-rose-50"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Typing indicator */}
        {activeTypers.length > 0 && (
          <div className="px-5 py-1 text-[11px] italic text-slate-500">
            {activeTypers.join(', ')} {activeTypers.length === 1 ? 'is' : 'are'} typing...
          </div>
        )}

        {/* Composer */}
        <form onSubmit={handleSend} className="border-t border-slate-200 bg-white p-3">
          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-lg bg-slate-100 px-3 py-1.5 text-xs">
              <span className="truncate text-slate-600">
                Replying to <strong>{replyTo.sender?.first_name}</strong>: {replyTo.content}
              </span>
              <button type="button" onClick={() => setReplyTo(null)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
          )}

          {attachment && (
            <div className="mb-2 flex items-center justify-between rounded-lg bg-gold-100 px-3 py-1.5 text-xs text-navy-900">
              <span className="truncate font-medium">Attached: {attachment.name}</span>
              <button type="button" onClick={() => setAttachment(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {attachError && (
            <div className="mb-2 rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600">
              {attachError}
            </div>
          )}

          <div className="flex items-center gap-2">
            <label
              title="Attach image or PDF (max 300 KB)"
              className="cursor-pointer rounded-xl border border-slate-200 p-2.5 text-slate-500 hover:bg-slate-50"
            >
              <Paperclip className="h-4 w-4" />
              <input
                type="file"
                accept="image/*,.pdf,.doc,.docx,.xlsx"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const check = validateUploadFile(f, 'Attachment');
                  if (!check.valid) {
                    setAttachError(check.error);
                    e.target.value = '';
                    return;
                  }
                  setAttachError('');
                  setAttachment(f);
                }}
                className="hidden"
              />
            </label>
            <UploadInfoHint text="Required size: 250 KB – 300 KB (max 300 KB). Accepted: Image, PDF, or Document." />
            <input
              type="text"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                handleTyping();
              }}
              placeholder="Write a message to the 2014 Set..."
              className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-navy-700"
            />
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </form>
      </div>

      {/* Create Group Modal (Admin) */}
      {newGroupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/70 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-navy-900">Create Chat Group</h3>
            <form onSubmit={handleCreateGroup} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Group Name</label>
                <input
                  type="text"
                  required
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="e.g. Welfare Committee"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Group Type</label>
                <select
                  value={newGroupType}
                  onChange={(e) => setNewGroupType(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
                >
                  <option value="general">General Community</option>
                  <option value="committee">Committee</option>
                  <option value="admin">Admin Group</option>
                  <option value="custom">Custom Group</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  placeholder="Purpose of this channel..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewGroupOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-white"
                >
                  Create Group
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmModal
        open={Boolean(deleteMsgTarget)}
        title="Delete Message?"
        message="Are you sure you want to delete this message from the chat?"
        onCancel={() => setDeleteMsgTarget(null)}
        onConfirm={handleDeleteMessage}
      />
    </div>
  );
}
