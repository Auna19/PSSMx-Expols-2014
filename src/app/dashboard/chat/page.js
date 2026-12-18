'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCheck,
  FileText,
  Hash,
  MessageCircle,
  Mic,
  Paperclip,
  Pause,
  Pencil,
  Play,
  Plus,
  Reply,
  Search,
  Send,
  Square,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { formatDateTime } from '@/lib/formatters';
import { validateUploadFile } from '@/lib/constants';
import { compressImageIfNeeded } from '@/lib/image-compress';
import UploadInfoHint from '@/components/ui/UploadInfoHint';
import { useToast } from '@/components/ui/ToastProvider';
import ConfirmModal from '@/components/ui/ConfirmModal';
import VoiceNotePlayer from '@/components/chat/VoiceNotePlayer';

function extractChatStoragePath(fileUrl) {
  if (!fileUrl) return null;
  if (!fileUrl.startsWith('http')) return fileUrl;
  const marker = '/chat-attachments/';
  const idx = fileUrl.indexOf(marker);
  if (idx === -1) return null;
  const after = fileUrl.slice(idx + marker.length);
  return after.split('?')[0];
}

export default function CommunityChatPage() {
  const { profile, role } = useProfile();
  const toast = useToast();
  const isAdmin = ['super_admin', 'admin'].includes(role);
  const isSuperAdmin = role === 'super_admin';

  const [groups, setGroups] = useState([]);
  const [dmThreads, setDmThreads] = useState([]);
  const [unreadCounts, setUnreadCounts] = useState({});
  const [activeGroup, setActiveGroup] = useState(null);
  const [messages, setMessages] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState({});
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [attachmentPreview, setAttachmentPreview] = useState('');
  const [attachError, setAttachError] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sending, setSending] = useState(false);
  const [deleteMsgTarget, setDeleteMsgTarget] = useState(null);
  const [lightboxImage, setLightboxImage] = useState(null);

  // Admin create / edit channel modal
  const [channelModalOpen, setChannelModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState(null);
  const [channelName, setChannelName] = useState('');
  const [channelType, setChannelType] = useState('custom');
  const [channelDesc, setChannelDesc] = useState('');
  const [channelBusy, setChannelBusy] = useState(false);
  const [deleteChannelTarget, setDeleteChannelTarget] = useState(null);

  // Direct Message picker modal
  const [dmPickerOpen, setDmPickerOpen] = useState(false);
  const [alumniList, setAlumniList] = useState([]);
  const [alumniSearch, setAlumniSearch] = useState('');
  const [dmBusy, setDmBusy] = useState(false);

  // Voice note recording state
  const [recordingState, setRecordingState] = useState('idle'); // 'idle' | 'recording' | 'paused' | 'recorded'
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState(null);
  const [voiceUrl, setVoiceUrl] = useState('');
  const [voiceMimeType, setVoiceMimeType] = useState('audio/webm');

  const bottomRef = useRef(null);
  const channelRef = useRef(null);
  const loadMessagesRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  const loadChannelsAndDms = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const [groupsRes, dmRes] = await Promise.all([
      supabase
        .from('chat_groups')
        .select('*')
        .eq('is_direct', false)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: true }),
      fetch('/api/chat/dm').then((r) => (r.ok ? r.json() : { threads: [] })).catch(() => ({ threads: [] })),
    ]);

    let channelList = groupsRes.data || [];
    if (groupsRes.error) {
      const fallbackRes = await supabase
        .from('chat_groups')
        .select('*')
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: true });
      channelList = (fallbackRes.data || []).filter((g) => !g.is_direct);
    }
    const threadsList = dmRes.threads || [];
    setGroups(channelList);
    setDmThreads(threadsList);

    return { channelList, threadsList };
  }, []);

  const openDirectMessage = useCallback(
    async (targetProfileId) => {
      if (!targetProfileId || targetProfileId === profile?.id) return;
      setDmBusy(true);
      try {
        const res = await fetch('/api/chat/dm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target_profile_id: targetProfileId }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || 'Could not open direct message.');
          return;
        }
        const thread = json.thread;
        setDmThreads((prev) => {
          const exists = prev.some((t) => t.id === thread.id);
          return exists ? prev : [thread, ...prev];
        });
        setActiveGroup(thread);
        setDmPickerOpen(false);
      } finally {
        setDmBusy(false);
      }
    },
    [profile?.id, toast]
  );

  const refreshUnreadCounts = useCallback(
    async (currentActiveId) => {
      if (!profile?.id || !isSupabaseConfigured()) return;
      const supabase = createClient();
      const [memberRes, msgRes] = await Promise.all([
        supabase
          .from('chat_group_members')
          .select('group_id, last_read_at')
          .eq('member_id', profile.id),
        supabase
          .from('messages')
          .select('id, group_id, sender_id, created_at')
          .eq('is_deleted', false)
          .neq('sender_id', profile.id)
          .order('created_at', { ascending: false })
          .limit(500),
      ]);

      const lastReadMap = new Map();
      for (const row of memberRes.data || []) {
        lastReadMap.set(row.group_id, row.last_read_at || null);
      }

      const counts = {};
      for (const m of msgRes.data || []) {
        if (m.group_id === currentActiveId) continue;
        const lastRead = lastReadMap.get(m.group_id);
        if (!lastRead || new Date(m.created_at) > new Date(lastRead)) {
          counts[m.group_id] = (counts[m.group_id] || 0) + 1;
        }
      }
      if (currentActiveId) counts[currentActiveId] = 0;
      setUnreadCounts(counts);
    },
    [profile?.id]
  );

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    loadChannelsAndDms().then((res) => {
      if (!res) return;
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const dmTarget = params.get('dm');
        if (dmTarget && profile?.id) {
          openDirectMessage(dmTarget);
          return;
        }
      }
      if (res.channelList.length > 0 && !activeGroup) {
        const first = res.channelList[0];
        setActiveGroup(first);
        refreshUnreadCounts(first.id);
      } else {
        refreshUnreadCounts(activeGroup?.id);
      }
    });
  }, [loadChannelsAndDms, profile?.id, refreshUnreadCounts]);

  // Listen globally for incoming messages in other channels to update unread badges live
  useEffect(() => {
    if (!profile?.id || !isSupabaseConfigured()) return;
    const supabase = createClient();
    const globalSub = supabase
      .channel(`unread-counts-${profile.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const msg = payload.new;
          if (!msg || msg.sender_id === profile.id) return;
          if (msg.group_id === activeGroup?.id) return;
          setUnreadCounts((prev) => ({
            ...prev,
            [msg.group_id]: (prev[msg.group_id] || 0) + 1,
          }));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(globalSub);
    };
  }, [profile?.id, activeGroup?.id]);

  useEffect(() => {
    if (!activeGroup?.id || !profile?.id || !isSupabaseConfigured()) return;
    const supabase = createClient();

    const loadMessages = async () => {
      const res = await fetch(`/api/chat/message?groupId=${encodeURIComponent(activeGroup.id)}`);
      if (!res.ok) return;
      const json = await res.json();
      setMessages(json.messages || []);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'nearest' }), 80);
      setUnreadCounts((prev) => ({ ...prev, [activeGroup.id]: 0 }));
    };

    loadMessagesRef.current = loadMessages;
    loadMessages();

    // Debounced reload prevents 300-user thundering herd on rapid message/attachment bursts
    let reloadTimer = null;
    const scheduleReload = () => {
      if (reloadTimer) clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => {
        loadMessages();
      }, 350);
    };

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
          scheduleReload();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'message_attachments',
        },
        () => {
          scheduleReload();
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

  const handleSelectAttachment = async (e) => {
    const raw = e.target.files?.[0];
    if (!raw) return;
    const f = await compressImageIfNeeded(raw, 285);
    const check = validateUploadFile(f, 'Attachment');
    if (!check.valid) {
      setAttachError(check.error);
      e.target.value = '';
      return;
    }
    setAttachError('');
    setAttachment(f);
    if (f.type?.startsWith('image/')) {
      setAttachmentPreview(URL.createObjectURL(f));
    } else {
      setAttachmentPreview('');
    }
  };

  const clearAttachment = () => {
    setAttachment(null);
    setAttachmentPreview('');
    setAttachError('');
  };

  const stopMicTracks = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  const cancelRecording = () => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    stopMicTracks();
    if (voiceUrl) URL.revokeObjectURL(voiceUrl);
    chunksRef.current = [];
    setVoiceBlob(null);
    setVoiceUrl('');
    setRecordSeconds(0);
    setRecordingState('idle');
  };

  const startRecording = async () => {
    if (typeof window === 'undefined' || !navigator?.mediaDevices?.getUserMedia) {
      toast.error('Voice recording is not supported on this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const candidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const supportedType = candidates.find(
        (t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(t)
      );

      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);
      const activeMime = recorder.mimeType || supportedType || 'audio/webm';
      setVoiceMimeType(activeMime);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || activeMime || 'audio/webm';
        setVoiceMimeType(finalMime);
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size > 0) {
          setVoiceBlob(blob);
          setVoiceUrl(URL.createObjectURL(blob));
          setRecordingState('recorded');
        } else {
          setRecordingState('idle');
          toast.error('No audio was captured. Please check your microphone.');
        }
        stopMicTracks();
      };

      recorder.start();
      setRecordSeconds(0);
      setRecordingState('recording');
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      stopMicTracks();
      toast.error(err?.message || 'Microphone permission denied.');
    }
  };

  const pauseOrResumeRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording' && typeof rec.pause === 'function') {
      rec.pause();
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setRecordingState('paused');
    } else if (rec.state === 'paused' && typeof rec.resume === 'function') {
      rec.resume();
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
      setRecordingState('recording');
    }
  };

  const stopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    rec.stop();
  };

  useEffect(() => {
    return () => {
      stopMicTracks();
    };
  }, []);

  const handleSend = async (e) => {
    e.preventDefault();
    if ((!text.trim() && !attachment && !voiceBlob) || !activeGroup?.id || !profile?.id) return;

    setSending(true);
    try {
      const supabase = createClient();

      // Prepare file to upload (either attachment or recorded voice note)
      let fileToUpload = attachment;
      if (!fileToUpload && voiceBlob) {
        const ext = voiceMimeType.includes('mp4')
          ? 'm4a'
          : voiceMimeType.includes('ogg')
            ? 'ogg'
            : 'webm';
        fileToUpload = new File([voiceBlob], `Voice-Note-${Date.now()}.${ext}`, {
          type: voiceMimeType,
        });
      }

      // Upload attachment FIRST so media is ready before Realtime notifies listeners
      let uploadedPath = null;
      if (fileToUpload) {
        const safeName = fileToUpload.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const path = `${activeGroup.id}/${Date.now()}-${safeName}`;
        const { error: upErr } = await supabase.storage
          .from('chat-attachments')
          .upload(path, fileToUpload);

        if (upErr) {
          toast.error(upErr.message || 'Could not upload attachment.');
          setSending(false);
          return;
        }
        uploadedPath = path;
      }

      const msgRes = await fetch('/api/chat/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          group_id: activeGroup.id,
          content: text.trim() || null,
          reply_to_id: replyTo?.id || null,
          attachment:
            uploadedPath && fileToUpload
              ? {
                  file_url: uploadedPath,
                  file_name: fileToUpload.name,
                  file_type: fileToUpload.type || 'application/octet-stream',
                  file_size: fileToUpload.size,
                }
              : null,
        }),
      });

      const msgJson = await msgRes.json();
      if (!msgRes.ok) {
        toast.error(msgJson.error || 'Could not send message.');
        setSending(false);
        return;
      }

      fetch('/api/push/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'chat',
          group_id: activeGroup.id,
          message:
            text.trim() ||
            (voiceBlob ? 'Sent a voice note' : attachment ? `Shared ${attachment.name}` : 'New message'),
        }),
      }).catch(() => {});

      setText('');
      clearAttachment();
      if (voiceBlob) cancelRecording();
      setReplyTo(null);
      await loadMessagesRef.current?.();
    } catch (err) {
      toast.error(err.message || 'Failed to send message.');
    }
    setSending(false);
  };

  const handleDeleteMessage = async () => {
    if (!deleteMsgTarget) return;
    const targetId = deleteMsgTarget.id;
    const res = await fetch(`/api/chat/message?id=${encodeURIComponent(targetId)}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    setDeleteMsgTarget(null);
    if (!res.ok) {
      toast.error(json.error || 'Could not delete message.');
      return;
    }
    setMessages((prev) =>
      prev.map((m) =>
        m.id === targetId
          ? { ...m, is_deleted: true, content: 'This message was removed.', attachments: [] }
          : m
      )
    );
    toast.info('This message was removed.');
    await loadMessagesRef.current?.();
  };

  const openCreateChannelModal = () => {
    setEditingChannel(null);
    setChannelName('');
    setChannelType('custom');
    setChannelDesc('');
    setChannelModalOpen(true);
  };

  const openEditChannelModal = (g) => {
    setEditingChannel(g);
    setChannelName(g.name || '');
    setChannelType(g.group_type || 'custom');
    setChannelDesc(g.description || '');
    setChannelModalOpen(true);
  };

  const handleSaveChannel = async (e) => {
    e.preventDefault();
    if (!channelName.trim()) return;
    setChannelBusy(true);

    try {
      if (editingChannel) {
        const res = await fetch('/api/admin/chat-channels', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editingChannel.id,
            name: channelName.trim(),
            group_type: channelType,
            description: channelDesc.trim(),
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || 'Could not update channel.');
        } else {
          setGroups((prev) =>
            prev.map((g) => (g.id === editingChannel.id ? json.channel : g))
          );
          if (activeGroup?.id === editingChannel.id) {
            setActiveGroup(json.channel);
          }
          toast.success(`Channel "${json.channel.name}" updated.`);
          setChannelModalOpen(false);
        }
      } else {
        const supabase = createClient();
        const { data, error } = await supabase
          .from('chat_groups')
          .insert({
            name: channelName.trim(),
            description: channelDesc.trim(),
            group_type: channelType,
            created_by: profile?.id,
          })
          .select()
          .single();

        if (error || !data) {
          toast.error(error?.message || 'Could not create channel.');
        } else {
          setGroups((prev) => [...prev, data]);
          setActiveGroup(data);
          toast.success(`Channel "${data.name}" created.`);
          setChannelModalOpen(false);
        }
      }
    } finally {
      setChannelBusy(false);
    }
  };

  const handleDeleteChannel = async () => {
    if (!deleteChannelTarget) return;
    const target = deleteChannelTarget;
    const res = await fetch(`/api/admin/chat-channels?id=${encodeURIComponent(target.id)}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || 'Could not delete channel.');
      setDeleteChannelTarget(null);
      return;
    }

    const remaining = groups.filter((g) => g.id !== target.id);
    setGroups(remaining);
    if (activeGroup?.id === target.id) {
      setActiveGroup(remaining[0] || dmThreads[0] || null);
    }
    setDeleteChannelTarget(null);
    toast.success(`Channel "${target.name}" deleted.`);
  };

  const openDmPicker = async () => {
    setDmPickerOpen(true);
    setAlumniSearch('');
    if (alumniList.length === 0 && isSupabaseConfigured()) {
      const supabase = createClient();
      const { data } = await supabase
        .from('profiles')
        .select('id, first_name, last_name, avatar_url, occupation')
        .eq('account_status', 'active')
        .eq('is_deleted', false)
        .neq('id', profile?.id)
        .order('first_name', { ascending: true });
      setAlumniList(data || []);
    }
  };

  const filteredAlumni = useMemo(() => {
    const q = alumniSearch.trim().toLowerCase();
    if (!q) return alumniList;
    return alumniList.filter((a) =>
      `${a.first_name} ${a.last_name} ${a.occupation || ''}`.toLowerCase().includes(q)
    );
  }, [alumniList, alumniSearch]);

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => (m.content || '').toLowerCase().includes(q));
  }, [messages, searchQuery]);

  const activeTypers = Object.values(typingUsers).map((t) => t.name);

  const activeHeaderTitle = activeGroup?.is_direct
    ? `${activeGroup.peer?.first_name || ''} ${activeGroup.peer?.last_name || ''}`.trim() ||
      'Direct Message'
    : activeGroup?.name || 'Select a channel';

  const activeHeaderSubtitle = activeGroup?.is_direct
    ? 'Private 1-to-1 Alumni Conversation'
    : activeGroup?.description || '';

  return (
    <div className="flex h-[calc(100dvh-10.5rem)] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:h-[calc(100dvh-7.5rem)] lg:flex-row">
      {/* Left Sidebar: Community Channels + Direct Messages */}
      <div className="flex w-full shrink-0 flex-col border-b border-slate-200 bg-slate-50/70 lg:w-76 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-navy-900">
            Community Channels
          </h2>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateChannelModal}
              className="motion-btn rounded-lg bg-navy-900 p-1.5 text-white hover:bg-navy-800"
              title="Create Channel"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex gap-2 overflow-x-auto p-3 lg:flex-1 lg:flex-col lg:overflow-y-auto">
          {groups.map((g) => {
            const active = activeGroup?.id === g.id;
            return (
              <div
                key={g.id}
                className={`group flex shrink-0 items-center justify-between gap-1.5 rounded-xl px-3 py-2 text-xs transition-colors ${
                  active
                    ? 'bg-navy-900 text-white font-semibold'
                    : 'border border-slate-200/70 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveGroup(g)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <Hash className={`h-4 w-4 shrink-0 ${active ? 'text-gold-400' : 'text-slate-400'}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate">{g.name}</p>
                      {(unreadCounts[g.id] || 0) > 0 && (
                        <span className="inline-flex min-w-[18px] shrink-0 items-center justify-center rounded-full bg-gold-500 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-navy-950">
                          {unreadCounts[g.id] > 99 ? '99+' : unreadCounts[g.id]}
                        </span>
                      )}
                    </div>
                    <p className={`text-[10px] capitalize ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                      {g.group_type}
                    </p>
                  </div>
                </button>
                {isSuperAdmin && (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditChannelModal(g);
                      }}
                      title="Edit Channel"
                      className={`rounded p-1 ${
                        active ? 'text-slate-300 hover:bg-navy-800 hover:text-white' : 'text-slate-400 hover:bg-slate-200 hover:text-navy-900'
                      }`}
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteChannelTarget(g);
                      }}
                      title="Delete Channel"
                      className={`rounded p-1 ${
                        active ? 'text-rose-300 hover:bg-rose-950/60' : 'text-rose-500 hover:bg-rose-50'
                      }`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {/* Direct Messages Section */}
          <div className="hidden pt-3 lg:block">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Direct Messages
              </span>
              <button
                type="button"
                onClick={openDmPicker}
                title="New Private Message"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-navy-900 hover:bg-slate-100"
              >
                <UserPlus className="h-3 w-3 text-gold-600" />
                <span>New DM</span>
              </button>
            </div>
            {dmThreads.length === 0 ? (
              <p className="px-1 text-[11px] text-slate-400">
                No private chats yet. Click &ldquo;New DM&rdquo; to message a classmate.
              </p>
            ) : (
              <div className="space-y-1.5">
                {dmThreads.map((t) => {
                  const active = activeGroup?.id === t.id;
                  const peerName = t.peer
                    ? `${t.peer.first_name} ${t.peer.last_name}`
                    : 'Alumni Member';
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveGroup(t)}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'bg-navy-900 text-white font-semibold'
                          : 'border border-slate-200/70 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <MessageCircle className={`h-4 w-4 shrink-0 ${active ? 'text-gold-400' : 'text-slate-400'}`} />
                      <span className="truncate">{peerName}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Mobile DM Quick Button */}
        <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 lg:hidden">
          <button
            type="button"
            onClick={openDmPicker}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-navy-900"
          >
            <MessageCircle className="h-3.5 w-3.5 text-gold-600" />
            <span>Private Messages ({dmThreads.length})</span>
          </button>
          <span className="text-[11px] font-semibold text-emerald-700">
            {onlineUsers.length} Online
          </span>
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
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div>
              <h3 className="text-sm font-bold text-navy-900">{activeHeaderTitle}</h3>
              {activeHeaderSubtitle && (
                <p className="text-[11px] text-slate-500">{activeHeaderSubtitle}</p>
              )}
            </div>
            {isSuperAdmin && activeGroup && !activeGroup.is_direct && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEditChannelModal(activeGroup)}
                  aria-label="Edit Channel"
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                  title="Edit Channel"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteChannelTarget(activeGroup)}
                  aria-label="Delete Channel"
                  className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100"
                  title="Delete Channel"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              aria-label="Search messages"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search messages..."
              className="w-full rounded-xl border border-slate-200 py-1.5 pl-8 pr-8 text-xs focus:border-navy-700"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear message search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-500 hover:text-navy-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 space-y-4 overflow-y-auto bg-surface p-5">
          {visibleMessages.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              {searchQuery.trim()
                ? 'No messages match your search.'
                : 'No messages yet. Start the conversation!'}
            </div>
          ) : (
            visibleMessages.map((m) => {
              const isMe = m.sender_id === profile?.id;
              const parentMsg = m.reply_to_id
                ? messages.find((x) => x.id === m.reply_to_id)
                : null;
              return (
                <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`group relative max-w-[85%] rounded-2xl px-4 py-2.5 shadow-xs sm:max-w-[70%] ${
                      isMe
                        ? 'bg-navy-900 text-white rounded-br-xs'
                        : 'border border-slate-200 bg-white text-slate-800 rounded-bl-xs'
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

                    {(m.is_deleted || m.content) && (
                      <p className={`whitespace-pre-wrap text-xs leading-relaxed ${m.is_deleted ? 'italic opacity-70' : ''}`}>
                        {m.is_deleted ? 'This message was removed.' : m.content}
                      </p>
                    )}

                    {!m.is_deleted &&
                      (m.attachments || []).map((att) => {
                        const attSrc = att.resolved_url || att.file_url;
                        const isImage =
                          att.file_type?.startsWith('image/') ||
                          /\.(png|jpe?g|gif|webp)$/i.test(att.file_name || '');
                        const isAudio =
                          att.file_type?.startsWith('audio/') ||
                          /\.(webm|ogg|m4a|mp3|wav)$/i.test(att.file_name || '');
                        return (
                          <div key={att.id} className="mt-2">
                            {isImage ? (
                              <button
                                type="button"
                                onClick={() => setLightboxImage({ src: attSrc, name: att.file_name })}
                                className="block overflow-hidden rounded-xl border border-black/10 bg-black/5"
                              >
                                <img
                                  src={attSrc}
                                  alt={att.file_name || 'Chat image'}
                                  className="max-h-60 min-w-[140px] w-auto object-contain"
                                />
                              </button>
                            ) : isAudio ? (
                              <VoiceNotePlayer src={attSrc} variant={isMe ? 'me' : 'other'} />
                            ) : (
                              <a
                                href={attSrc}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-2 rounded-lg bg-black/10 px-3 py-1.5 text-xs underline"
                              >
                                <FileText className="h-4 w-4" />
                                <span>{att.file_name}</span>
                              </a>
                            )}
                          </div>
                        );
                      })}

                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px]">
                      {!m.is_deleted ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setReplyTo(m)}
                            title="Reply"
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                              isMe
                                ? 'text-slate-300 hover:bg-navy-800 hover:text-white'
                                : 'text-slate-500 hover:bg-slate-100 hover:text-navy-900'
                            }`}
                          >
                            <Reply className="h-3 w-3" />
                            <span>Reply</span>
                          </button>
                          {(isMe || isAdmin) && (
                            <button
                              type="button"
                              onClick={() => setDeleteMsgTarget(m)}
                              title="Delete"
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                                isMe
                                  ? 'text-rose-300 hover:bg-rose-950/60 hover:text-rose-200'
                                  : 'text-rose-600 hover:bg-rose-50'
                              }`}
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <span />
                      )}
                      <div className="flex items-center gap-1.5 opacity-70">
                        <span>{formatDateTime(m.created_at)}</span>
                        {isMe && <CheckCheck className="h-3 w-3 text-gold-400" />}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Typing indicator */}
        {activeTypers.length > 0 && (
          <div className="bg-surface px-5 py-1 text-[11px] italic text-slate-500">
            {activeTypers.join(', ')} {activeTypers.length === 1 ? 'is' : 'are'} typing...
          </div>
        )}

        {/* Composer */}
        <form onSubmit={handleSend} className="shrink-0 border-t border-slate-200 bg-white p-3">
          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-xl bg-slate-100 px-3 py-1.5 text-xs">
              <span className="truncate text-slate-600">
                Replying to <strong>{replyTo.sender?.first_name}</strong>:{' '}
                {replyTo.content || 'Attachment'}
              </span>
              <button type="button" onClick={() => setReplyTo(null)}>
                <X className="h-3.5 w-3.5 text-slate-500" />
              </button>
            </div>
          )}

          {attachment && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-gold-100 px-3 py-1.5 text-xs text-navy-900">
              <div className="flex items-center gap-2 min-w-0">
                {attachmentPreview && (
                  <img
                    src={attachmentPreview}
                    alt="Preview"
                    className="h-9 w-9 rounded-lg object-cover border border-gold-400/50"
                  />
                )}
                <span className="truncate">
                  Selected: <strong>{attachment.name}</strong> ({Math.round(attachment.size / 1024)} KB)
                </span>
              </div>
              <button type="button" onClick={clearAttachment}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {attachError && <p className="mb-2 text-xs text-rose-600">{attachError}</p>}

          {/* Voice Note Recorder / Preview Bar */}
          {recordingState !== 'idle' && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-navy-900/15 bg-navy-900/5 px-3 py-2 text-xs">
              {(recordingState === 'recording' || recordingState === 'paused') ? (
                <>
                  <div className="flex items-center gap-2 font-semibold text-navy-900">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        recordingState === 'recording' ? 'animate-pulse bg-rose-600' : 'bg-amber-500'
                      }`}
                    />
                    <span>
                      {recordingState === 'recording' ? 'Recording' : 'Paused'} &bull;{' '}
                      {String(Math.floor(recordSeconds / 60)).padStart(2, '0')}:
                      {String(recordSeconds % 60).padStart(2, '0')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={pauseOrResumeRecording}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-navy-900 hover:bg-slate-50"
                    >
                      {recordingState === 'recording' ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          <span>Resume</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="inline-flex items-center gap-1 rounded-lg bg-navy-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-navy-800"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      <span>Stop</span>
                    </button>
                    <button
                      type="button"
                      onClick={cancelRecording}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Cancel</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <VoiceNotePlayer
                      src={voiceUrl}
                      variant="other"
                      fallbackDuration={recordSeconds}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={cancelRecording}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Discard</span>
                  </button>
                </>
              )}
            </div>
          )}

          <div className="flex w-full min-w-0 items-center gap-1.5 sm:gap-2">
            <label
              title="Attach image or PDF (max 300 KB)"
              className="shrink-0 cursor-pointer rounded-xl border border-slate-200 p-2 sm:p-2.5 text-slate-500 hover:bg-slate-50"
            >
              <Paperclip className="h-4 w-4" />
              <input
                type="file"
                accept="image/*,.pdf,.doc,.docx,.xlsx"
                onChange={handleSelectAttachment}
                className="hidden"
              />
            </label>
            {recordingState === 'idle' && (
              <button
                type="button"
                onClick={startRecording}
                title="Record Voice Note"
                className="shrink-0 rounded-xl border border-slate-200 p-2 sm:p-2.5 text-slate-600 hover:bg-slate-50 hover:text-navy-900"
              >
                <Mic className="h-4 w-4" />
              </button>
            )}
            <span className="hidden sm:inline-flex shrink-0">
              <UploadInfoHint text="Required size: max 300 KB. Accepted: Image, PDF, or Document." />
            </span>
            <input
              type="text"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                handleTyping();
              }}
              placeholder={
                activeGroup?.is_direct
                  ? `Message ${activeHeaderTitle}...`
                  : 'Write a message...'
              }
              className="min-w-0 w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-navy-700 sm:px-4 sm:py-2.5"
            />
            <button
              type="submit"
              disabled={sending}
              aria-label="Send message"
              className="motion-btn inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-navy-900 px-3 py-2 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60 sm:px-4 sm:py-2.5"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">{sending ? 'Sending...' : 'Send'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Create / Edit Channel Modal */}
      {channelModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <h3 className="text-base font-bold text-navy-900">
              {editingChannel ? 'Edit Community Channel' : 'Create Chat Channel'}
            </h3>
            <form onSubmit={handleSaveChannel} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Channel Name</label>
                <input
                  type="text"
                  required
                  value={channelName}
                  onChange={(e) => setChannelName(e.target.value)}
                  placeholder="e.g. Welfare Committee"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Channel Type</label>
                <select
                  value={channelType}
                  onChange={(e) => setChannelType(e.target.value)}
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
                  value={channelDesc}
                  onChange={(e) => setChannelDesc(e.target.value)}
                  placeholder="Purpose of this channel..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setChannelModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={channelBusy}
                  className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                >
                  {channelBusy ? 'Saving...' : editingChannel ? 'Save Changes' : 'Create Channel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Direct Message Alumni Picker Modal */}
      {dmPickerOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">Start Private Message</h3>
              <button type="button" onClick={() => setDmPickerOpen(false)} aria-label="Close private message picker">
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={alumniSearch}
                onChange={(e) => setAlumniSearch(e.target.value)}
                placeholder="Search classmate by name..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-navy-900"
              />
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto">
              {dmThreads.length > 0 && (
                <div className="mb-2 border-b border-slate-100 pb-2">
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Recent Conversations
                  </p>
                  {dmThreads.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setActiveGroup(t);
                        setDmPickerOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs hover:bg-slate-50"
                    >
                      <MessageCircle className="h-4 w-4 text-gold-600" />
                      <span className="font-semibold text-navy-900">
                        {t.peer?.first_name} {t.peer?.last_name}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {filteredAlumni.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  disabled={dmBusy}
                  onClick={() => openDirectMessage(a.id)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-100 p-2.5 text-left text-xs hover:border-gold-400 hover:bg-slate-50 disabled:opacity-50"
                >
                  <div>
                    <p className="font-bold text-navy-900">
                      {a.first_name} {a.last_name}
                    </p>
                    {a.occupation && <p className="text-[11px] text-slate-500">{a.occupation}</p>}
                  </div>
                  <span className="rounded-lg bg-navy-900 px-2.5 py-1 text-[11px] font-bold text-white">
                    Message
                  </span>
                </button>
              ))}
              {filteredAlumni.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-400">No matching alumni found.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Preview */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/90 p-4 backdrop-blur-xs"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxImage.src}
            alt={lightboxImage.name || 'Preview'}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteMsgTarget)}
        title="Delete Message?"
        message="Are you sure you want to delete this message from the chat?"
        onCancel={() => setDeleteMsgTarget(null)}
        onConfirm={handleDeleteMessage}
      />

      <ConfirmModal
        open={Boolean(deleteChannelTarget)}
        title="Delete Community Channel?"
        message={
          deleteChannelTarget
            ? `Permanently delete "${deleteChannelTarget.name}" and all messages inside it? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Channel"
        variant="danger"
        onCancel={() => setDeleteChannelTarget(null)}
        onConfirm={handleDeleteChannel}
      />
    </div>
  );
}
