'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  History,
  KeyRound,
  MailPlus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { canUserPerform, NIGERIAN_STATES } from '@/lib/constants';
import { formatDate, formatNaira } from '@/lib/formatters';
import StatusBadge from '@/components/ui/StatusBadge';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/ToastProvider';

const PERMISSION_OPTIONS = [
  { key: 'set_opening_balance', label: 'Set Opening Balance' },
  { key: 'add_income', label: 'Add Other Income' },
  { key: 'add_expense', label: 'Add Expenses' },
  { key: 'export_reports', label: 'Export Financial Reports' },
  { key: 'view_financial_reports', label: 'View Financial Reports' },
  { key: 'invite_members', label: 'Invite Members' },
  { key: 'create_member_account', label: 'Create Member Accounts' },
  { key: 'suspend_member', label: 'Suspend Members' },
  { key: 'restore_member', label: 'Restore Suspended Members' },
  { key: 'verify_payments', label: 'Verify Payment Submissions' },
];

const DEFAULT_INVITE_MESSAGE = `Welcome to the Police Secondary School Minna (PSSM) 2014 Alumni Platform!
We are excited to have you join our growing alumni community. This platform was created to help us reconnect, stay informed, strengthen our relationships, share memories, and work together towards the growth and development of our alumni association.
Through the platform, you can connect with fellow classmates, access important updates, participate in alumni activities, and stay involved in our collective progress.
We are glad to have you on board. Let's reconnect, stay united, and build something meaningful together!
Once again, welcome home!

PSSM 2014 Alumni Association.`;

export default function AdminMembersPage() {
  const { profile, role, permissions } = useProfile();
  const toast = useToast();

  const [tab, setTab] = useState('members');
  const [members, setMembers] = useState([]);
  const [rolesMap, setRolesMap] = useState({});
  const [permsMap, setPermsMap] = useState({});
  const [invitations, setInvitations] = useState([]);
  const [invitationsLoaded, setInvitationsLoaded] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [historyMember, setHistoryMember] = useState(null);
  const [memberHistory, setMemberHistory] = useState([]);

  // Invite Modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    email: '',
    first_name: '',
    last_name: '',
    personal_message: DEFAULT_INVITE_MESSAGE,
  });
  const [inviteBusy, setInviteBusy] = useState(false);
  const [generatedLinkModal, setGeneratedLinkModal] = useState(null);

  // Create Member Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    first_name: '',
    middle_name: '',
    last_name: '',
    email: '',
    phone_number: '',
    whatsapp_number: '',
    gender: 'Male',
    state_of_origin: '',
    current_state: '',
    occupation: '',
    account_status: 'active',
  });
  const [createBusy, setCreateBusy] = useState(false);

  // Suspend / Restore / Delete / Permissions Modals
  const [suspendTarget, setSuspendTarget] = useState(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [bulkDeleteMembersOpen, setBulkDeleteMembersOpen] = useState(false);
  const [bulkDeleteReason, setBulkDeleteReason] = useState('');
  const [bulkDeleteConfirmText, setBulkDeleteConfirmText] = useState('');
  const [selectedInviteIds, setSelectedInviteIds] = useState([]);
  const [deleteInviteTargets, setDeleteInviteTargets] = useState(null);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [permTarget, setPermTarget] = useState(null);
  const [permDraft, setPermDraft] = useState({});
  const [actionBusy, setActionBusy] = useState(false);
  const [resendingId, setResendingId] = useState(null);
  const [emailConfigured, setEmailConfigured] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);

  const canInvite = canUserPerform(role, permissions, 'invite_members');
  const canCreate = canUserPerform(role, permissions, 'create_member_account');
  const canSuspend = canUserPerform(role, permissions, 'suspend_member');
  const canRestore = canUserPerform(role, permissions, 'restore_member');
  const isSuperAdmin = role === 'super_admin';

  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const [profRes, roleRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('*')
        .eq('is_deleted', false)
        .order('created_at', { ascending: false }),
      supabase.from('user_roles').select('profile_id, role, permissions'),
    ]);
    setMembers(profRes.data || []);
    const rMap = {};
    const pMap = {};
    for (const r of roleRes.data || []) {
      rMap[r.profile_id] = r.role;
      pMap[r.profile_id] = r.permissions || {};
    }
    setRolesMap(rMap);
    setPermsMap(pMap);
  }, []);

  const loadInvitations = useCallback(async () => {
    if (!canInvite) return;
    try {
      const res = await fetch('/api/admin/invitations', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setInvitations(json.invitations || []);
        if (typeof json.email_configured === 'boolean') {
          setEmailConfigured(json.email_configured);
        }
      }
    } finally {
      setInvitationsLoaded(true);
    }
  }, [canInvite]);

  useEffect(() => {
    load();
  }, [load]);

  // Fetch invitations immediately on mount (in parallel with members) so metrics never lag behind
  useEffect(() => {
    if (canInvite) {
      loadInvitations();
    }
  }, [canInvite, loadInvitations]);

  const activatePendingMember = async (memberId) => {
    const res = await fetch('/api/admin/members/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile_id: memberId, action: 'activate' }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || 'Could not activate member account.');
      return;
    }
    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, account_status: 'active' } : m))
    );
    toast.success('Member account activated.');
  };

  const updateRole = async (memberId, nextRole) => {
    if (!isSuperAdmin) {
      toast.error('Only the Super Admin can change user roles.');
      return;
    }
    const res = await fetch('/api/admin/members/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile_id: memberId, action: 'update_role', role: nextRole }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || 'Could not update member role.');
      return;
    }
    setRolesMap((prev) => ({ ...prev, [memberId]: nextRole }));
    toast.success(`Member role updated to ${nextRole.replace('_', ' ')}.`);
  };

  const openContributionHistory = async (member) => {
    setHistoryMember(member);
    const supabase = createClient();
    const { data } = await supabase
      .from('contribution_months')
      .select('*')
      .eq('member_id', member.id)
      .order('year', { ascending: true })
      .order('month', { ascending: true });
    setMemberHistory(data || []);
  };

  const handleSendInvite = async (e) => {
    e.preventDefault();
    setInviteBusy(true);
    try {
      const res = await fetch('/api/admin/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(inviteForm),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to send invitation.');
      } else {
        toast.success(
          json.email_sent
            ? `Invitation emailed to ${inviteForm.email}.`
            : 'Invitation created! Copy the link below to share.'
        );
        setInviteOpen(false);
        setInviteForm({ email: '', first_name: '', last_name: '', personal_message: DEFAULT_INVITE_MESSAGE });
        if (!json.email_sent && json.invite_url) {
          setGeneratedLinkModal({
            title: 'Invitation Link Ready to Share',
            subtitle:
              json.email_note ||
              'Automated email delivery is not configured on this server yet. Copy or send this one-time registration link directly:',
            url: json.invite_url,
            email: json.invitation?.email || '',
          });
        }
        if (json.invitation) {
          setInvitations((prev) => [
            { ...json.invitation, invite_url: json.invite_url || null },
            ...prev.filter((item) => item.id !== json.invitation.id),
          ]);
          setInvitationsLoaded(true);
        } else {
          loadInvitations();
        }
      }
    } finally {
      setInviteBusy(false);
    }
  };

  const handleCreateMember = async (e) => {
    e.preventDefault();
    setCreateBusy(true);
    try {
      const res = await fetch('/api/admin/create-member', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createForm),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to create member account.');
      } else {
        toast.success(
          json.email_sent
            ? 'Member account created and password setup link sent.'
            : 'Member account created! Share the password setup link below.'
        );
        setCreateOpen(false);
        setCreateForm({
          first_name: '',
          middle_name: '',
          last_name: '',
          email: '',
          phone_number: '',
          whatsapp_number: '',
          gender: 'Male',
          state_of_origin: '',
          current_state: '',
          occupation: '',
          account_status: 'active',
        });
        if (!json.email_sent && json.setup_url) {
          setGeneratedLinkModal({
            title: 'Password Setup Link',
            subtitle: 'Share this secure link with the member so they can set their own password:',
            url: json.setup_url,
          });
        }
        await load();
      }
    } finally {
      setCreateBusy(false);
    }
  };

  const handleSuspendConfirm = async (e) => {
    e.preventDefault();
    if (!suspendTarget) return;
    setActionBusy(true);
    try {
      const res = await fetch('/api/admin/members/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile_id: suspendTarget.id,
          action: 'suspend',
          reason: suspendReason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Could not suspend account.');
      } else {
        toast.success('Member account suspended.');
        setSuspendTarget(null);
        setSuspendReason('');
        await load();
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleRestoreConfirm = async () => {
    if (!restoreTarget) return;
    setActionBusy(true);
    try {
      const res = await fetch('/api/admin/members/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile_id: restoreTarget.id,
          action: 'restore',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Could not restore account.');
      } else {
        toast.success('Member account restored to active.');
        setRestoreTarget(null);
        await load();
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteConfirm = async (e) => {
    e.preventDefault();
    if (!deleteTarget) return;
    setActionBusy(true);
    try {
      const res = await fetch('/api/admin/members/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile_id: deleteTarget.id,
          action: 'delete',
          confirm_text: deleteConfirmText,
          reason: deleteReason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Could not delete account.');
      } else {
        toast.success('Member account deleted and personal data anonymized. Financial records preserved.');
        setDeleteTarget(null);
        setDeleteConfirmText('');
        setDeleteReason('');
        await load();
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleSavePermissions = async (e) => {
    e.preventDefault();
    if (!permTarget) return;
    setActionBusy(true);
    try {
      const res = await fetch('/api/admin/members/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile_id: permTarget.id,
          action: 'update_permissions',
          permissions: permDraft,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to update permissions.');
      } else {
        toast.success('Permissions updated.');
        setPermTarget(null);
        await load();
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleInviteAction = async (id, action) => {
    if (action === 'resend') setResendingId(id);
    try {
      const res = await fetch('/api/admin/invitations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to update invitation.');
      } else {
        if (action === 'revoke') {
          toast.success('Invitation revoked.');
        } else if (json.email_sent) {
          toast.success(`Invitation email resent to ${json.invitation?.email || 'member'}.`);
        } else {
          toast.success('Invitation link refreshed! Share the link with the member.');
        }
        if (action === 'resend' && !json.email_sent && json.invite_url) {
          setGeneratedLinkModal({
            title: 'Refreshed Invitation Link',
            subtitle:
              json.email_note ||
              'Share this updated registration link directly with the invited member:',
            url: json.invite_url,
            email: json.invitation?.email || '',
          });
        }
        if (action === 'revoke') {
          setInvitations((prev) =>
            prev.map((item) =>
              item.id === id ? { ...item, status: 'revoked', revoked_at: new Date().toISOString() } : item
            )
          );
        } else if (json.invitation) {
          setInvitations((prev) =>
            prev.map((item) =>
              item.id === id
                ? { ...item, ...json.invitation, invite_url: json.invite_url || item.invite_url }
                : item
            )
          );
        } else {
          loadInvitations();
        }
        setRevokeTarget(null);
      }
    } catch {
      toast.error('Network error while updating invitation.');
    } finally {
      if (action === 'resend') setResendingId(null);
    }
  };

  const handleDeleteInvitationsConfirm = async () => {
    if (!deleteInviteTargets?.length) return;
    setActionBusy(true);
    try {
      const ids = deleteInviteTargets.map((inv) => inv.id);
      const res = await fetch('/api/admin/invitations', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Could not delete invitation(s).');
      } else {
        const removed = new Set(json.deleted_ids || ids);
        setInvitations((prev) => prev.filter((item) => !removed.has(item.id)));
        setSelectedInviteIds((prev) => prev.filter((id) => !removed.has(id)));
        toast.success(
          removed.size === 1
            ? 'Invitation deleted.'
            : `${removed.size} invitations deleted.`
        );
        setDeleteInviteTargets(null);
      }
    } catch {
      toast.error('Network error while deleting invitation(s).');
    } finally {
      setActionBusy(false);
    }
  };

  const handleBulkDeleteMembersConfirm = async (e) => {
    e.preventDefault();
    if (!selectedMemberIds.length) return;
    setActionBusy(true);
    try {
      const res = await fetch('/api/admin/members/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bulk_delete',
          profile_ids: selectedMemberIds,
          reason: bulkDeleteReason,
          confirm_text: bulkDeleteConfirmText,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Could not delete selected member accounts.');
      } else {
        const removed = new Set(json.deleted_ids || selectedMemberIds);
        setMembers((prev) => prev.filter((m) => !removed.has(m.id)));
        setSelectedMemberIds([]);
        setBulkDeleteMembersOpen(false);
        setBulkDeleteReason('');
        setBulkDeleteConfirmText('');
        toast.success(
          `${removed.size} member account${removed.size === 1 ? '' : 's'} deleted. Financial records preserved.`
        );
      }
    } catch {
      toast.error('Network error while deleting member accounts.');
    } finally {
      setActionBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter !== 'all' && m.account_status !== statusFilter) return false;
      if (!q) return true;
      const full = `${m.first_name} ${m.last_name} ${m.email || ''} ${m.phone_number || ''}`.toLowerCase();
      return full.includes(q);
    });
  }, [members, search, statusFilter]);

  const selectableMembers = useMemo(
    () => filtered.filter((m) => m.id !== profile?.id),
    [filtered, profile?.id]
  );
  const allVisibleMembersSelected =
    selectableMembers.length > 0 &&
    selectableMembers.every((m) => selectedMemberIds.includes(m.id));
  const toggleSelectAllMembers = () => {
    if (allVisibleMembersSelected) {
      const visibleSet = new Set(selectableMembers.map((m) => m.id));
      setSelectedMemberIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedMemberIds, ...selectableMembers.map((m) => m.id)]);
      setSelectedMemberIds([...merged]);
    }
  };
  const toggleMemberSelect = (id) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const allInvitesSelected =
    invitations.length > 0 && invitations.every((inv) => selectedInviteIds.includes(inv.id));
  const toggleSelectAllInvites = () => {
    if (allInvitesSelected) {
      setSelectedInviteIds([]);
    } else {
      setSelectedInviteIds(invitations.map((inv) => inv.id));
    }
  };
  const toggleInviteSelect = (id) => {
    setSelectedInviteIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-navy-900">Member Management</h1>
          <p className="text-xs text-slate-500">
            Invite alumni, create member accounts, manage suspensions and deletions, and inspect contribution records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap shrink-0">
          {canInvite && (
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="motion-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-navy-900 bg-white px-3 py-2 text-xs font-bold text-navy-900 hover:bg-slate-50"
            >
              <MailPlus className="h-3.5 w-3.5 shrink-0 text-gold-600" />
              <span>Invite Member</span>
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="motion-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-navy-900 px-3 py-2 text-xs font-bold text-white hover:bg-navy-800"
            >
              <UserPlus className="h-3.5 w-3.5 shrink-0 text-gold-400" />
              <span>Create Member Account</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('members')}
          className={`border-b-2 px-4 py-2.5 text-xs font-bold transition-colors ${
            tab === 'members'
              ? 'border-navy-900 text-navy-900'
              : 'border-transparent text-slate-500 hover:text-navy-900'
          }`}
        >
          Members ({members.length})
        </button>
        {canInvite && (
          <button
            type="button"
            onClick={() => setTab('invitations')}
            className={`border-b-2 px-4 py-2.5 text-xs font-bold transition-colors ${
              tab === 'invitations'
                ? 'border-navy-900 text-navy-900'
                : 'border-transparent text-slate-500 hover:text-navy-900'
            }`}
          >
            Invitations ({invitationsLoaded ? invitations.length : '…'})
          </button>
        )}
      </div>

      {tab === 'members' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, or phone..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {['all', 'active', 'pending', 'suspended'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize ${
                    statusFilter === st
                      ? 'bg-navy-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            {isSuperAdmin && selectedMemberIds.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs">
                <span className="font-semibold text-rose-900">
                  {selectedMemberIds.length} member{selectedMemberIds.length === 1 ? '' : 's'} selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedMemberIds([])}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkDeleteMembersOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Selected ({selectedMemberIds.length})</span>
                  </button>
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 uppercase text-slate-500">
                  {isSuperAdmin && (
                    <th className="w-9 py-3 pr-2">
                      <input
                        type="checkbox"
                        aria-label="Select all members"
                        checked={allVisibleMembersSelected}
                        disabled={selectableMembers.length === 0}
                        onChange={toggleSelectAllMembers}
                        className="h-4 w-4 rounded border-slate-300 text-navy-900 accent-navy-900"
                      />
                    </th>
                  )}
                  <th className="py-3 pr-4">Member</th>
                  <th className="py-3 px-4">Email &amp; Phone</th>
                  <th className="py-3 px-4">Registered</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((m) => {
                  const memberRole = rolesMap[m.id] || 'member';
                  const isSelf = m.id === profile?.id;
                  const isChecked = selectedMemberIds.includes(m.id);
                  return (
                    <tr key={m.id} className={isChecked ? 'bg-rose-50/40' : ''}>
                      {isSuperAdmin && (
                        <td className="w-9 py-3.5 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`Select ${m.first_name} ${m.last_name}`}
                            disabled={isSelf}
                            checked={isChecked}
                            onChange={() => toggleMemberSelect(m.id)}
                            className="h-4 w-4 rounded border-slate-300 text-navy-900 accent-navy-900 disabled:cursor-not-allowed disabled:opacity-40"
                          />
                        </td>
                      )}
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-2.5">
                          {m.avatar_url ? (
                            <img
                              src={m.avatar_url}
                              alt=""
                              className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200"
                            />
                          ) : (
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-900/10 text-[11px] font-bold text-navy-900">
                              {(m.first_name?.[0] || '') + (m.last_name?.[0] || '')}
                            </div>
                          )}
                          <div>
                            <p className="font-bold text-navy-900">
                              {m.first_name} {m.last_name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {m.created_by_admin ? 'Admin Created' : 'Registered Member'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        <p>{m.email || '—'}</p>
                        <p className="text-[11px] text-slate-400">{m.phone_number || '—'}</p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500">{formatDate(m.created_at)}</td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={m.account_status} />
                        {m.account_status === 'suspended' && m.suspension_reason && (
                          <p className="mt-1 max-w-[160px] truncate text-[10px] text-rose-600" title={m.suspension_reason}>
                            {m.suspension_reason}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {isSuperAdmin && !isSelf ? (
                          <select
                            value={memberRole}
                            onChange={(e) => updateRole(m.id, e.target.value)}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium"
                          >
                            <option value="member">Member</option>
                            <option value="finance_officer">Finance Officer</option>
                            <option value="admin">Admin</option>
                            <option value="super_admin">Super Admin</option>
                          </select>
                        ) : (
                          <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold capitalize text-slate-700">
                            {memberRole.replace('_', ' ')}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openContributionHistory(m)}
                            className="rounded-lg border border-slate-200 p-1.5 text-navy-900 hover:bg-slate-100"
                            title="Contribution History"
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>

                          {isSuperAdmin && !isSelf && (memberRole === 'admin' || memberRole === 'finance_officer') && (
                            <button
                              type="button"
                              onClick={() => {
                                setPermTarget(m);
                                setPermDraft(permsMap[m.id] || {});
                              }}
                              className="rounded-lg border border-gold-300 bg-gold-50 p-1.5 text-navy-900 hover:bg-gold-100"
                              title="Assign Permissions"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {m.account_status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => activatePendingMember(m.id)}
                              className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                              title="Approve & Activate"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {m.account_status === 'suspended' && canRestore && !isSelf && (
                            <button
                              type="button"
                              onClick={() => setRestoreTarget(m)}
                              className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                              title="Restore Account"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {m.account_status === 'active' && canSuspend && !isSelf && (
                            <button
                              type="button"
                              onClick={() => setSuspendTarget(m)}
                              className="rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-800 hover:bg-amber-100"
                              title="Suspend Account"
                            >
                              <UserX className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {isSuperAdmin && !isSelf && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(m)}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                              title="Delete Account (Super Admin)"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        </>
      )}

      {tab === 'invitations' && canInvite && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          {!emailConfigured && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <strong className="font-bold">Direct Share Mode:</strong> Automated inbox email delivery requires{' '}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">RESEND_API_KEY</code> and{' '}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">EMAIL_FROM</code> in your server environment. Until configured, use <strong>Copy Link</strong> or <strong>Resend</strong> to share the secure one-time registration link via Email or WhatsApp.
            </div>
          )}
          {selectedInviteIds.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs">
              <span className="font-semibold text-rose-900">
                {selectedInviteIds.length} invitation{selectedInviteIds.length === 1 ? '' : 's'} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedInviteIds([])}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDeleteInviteTargets(
                      invitations.filter((inv) => selectedInviteIds.includes(inv.id))
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Selected ({selectedInviteIds.length})</span>
                </button>
              </div>
            </div>
          )}
          {invitations.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              No invitations sent yet. Click &ldquo;Invite Member&rdquo; to invite an alumnus.
            </p>
          ) : (
            <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 uppercase text-slate-500">
                  <th className="w-9 py-3 pr-2">
                    <input
                      type="checkbox"
                      aria-label="Select all invitations"
                      checked={allInvitesSelected}
                      onChange={toggleSelectAllInvites}
                      className="h-4 w-4 rounded border-slate-300 text-navy-900 accent-navy-900"
                    />
                  </th>
                  <th className="py-3 pr-4">Invitee</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Sent</th>
                  <th className="py-3 px-4">Expires</th>
                  <th className="py-3 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invitations.map((inv) => {
                  const isChecked = selectedInviteIds.includes(inv.id);
                  return (
                  <tr key={inv.id} className={isChecked ? 'bg-rose-50/40' : ''}>
                    <td className="w-9 py-3 pr-2">
                      <input
                        type="checkbox"
                        aria-label={`Select invitation for ${inv.email}`}
                        checked={isChecked}
                        onChange={() => toggleInviteSelect(inv.id)}
                        className="h-4 w-4 rounded border-slate-300 text-navy-900 accent-navy-900"
                      />
                    </td>
                    <td className="py-3 pr-4 font-semibold text-navy-900">
                      {[inv.first_name, inv.last_name].filter(Boolean).join(' ') || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{inv.email}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={inv.status} />
                    </td>
                    <td className="py-3 px-4 text-slate-500">{formatDate(inv.created_at)}</td>
                    <td className="py-3 px-4 text-slate-500">{formatDate(inv.expires_at)}</td>
                    <td className="py-3 pl-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {inv.status !== 'accepted' && (
                          <>
                            {inv.status === 'pending' && inv.invite_url && (
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(inv.invite_url);
                                  toast.success(`Invitation link copied for ${inv.email}.`);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-slate-100"
                              >
                                <Copy className="h-3 w-3" />
                                <span>Copy Link</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={resendingId === inv.id}
                              onClick={() => handleInviteAction(inv.id, 'resend')}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-60"
                            >
                              <RefreshCw className={`h-3 w-3 ${resendingId === inv.id ? 'animate-spin' : ''}`} />
                              <span>{resendingId === inv.id ? 'Sending...' : 'Resend'}</span>
                            </button>
                            {inv.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => setRevokeTarget(inv)}
                                className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                              >
                                Revoke
                              </button>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteInviteTargets([inv])}
                          title="Delete Invitation"
                          aria-label={`Delete invitation for ${inv.email}`}
                          className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          )}
        </div>
      )}

      {/* Invite Member Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">Invite Member</h3>
              <button type="button" onClick={() => setInviteOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSendInvite} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Email Address *</label>
                <input
                  type="email"
                  required
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                  placeholder="classmate@example.com"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-navy-900"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">First Name</label>
                  <input
                    type="text"
                    value={inviteForm.first_name}
                    onChange={(e) => setInviteForm({ ...inviteForm, first_name: e.target.value })}
                    placeholder="e.g. Sarah"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-navy-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Last Name</label>
                  <input
                    type="text"
                    value={inviteForm.last_name}
                    onChange={(e) => setInviteForm({ ...inviteForm, last_name: e.target.value })}
                    placeholder="e.g. Kamaye"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-navy-900"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Personal Invitation Message (Optional)
                </label>
                <textarea
                  rows={7}
                  value={inviteForm.personal_message}
                  onChange={(e) => setInviteForm({ ...inviteForm, personal_message: e.target.value })}
                  placeholder="Welcome to the official 2014 Set alumni portal..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs leading-relaxed outline-none focus:border-navy-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inviteBusy}
                  className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  {inviteBusy ? 'Sending...' : 'Send Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Member Account Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">Create Member Account</h3>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateMember} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">First Name *</label>
                  <input
                    type="text"
                    required
                    value={createForm.first_name}
                    onChange={(e) => setCreateForm({ ...createForm, first_name: e.target.value })}
                    placeholder="e.g. Sarah"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Middle Name</label>
                  <input
                    type="text"
                    value={createForm.middle_name}
                    onChange={(e) => setCreateForm({ ...createForm, middle_name: e.target.value })}
                    placeholder="e.g. Tyabo"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={createForm.last_name}
                    onChange={(e) => setCreateForm({ ...createForm, last_name: e.target.value })}
                    placeholder="e.g. Kamaye"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    placeholder="classmate@example.com"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Phone Number</label>
                  <input
                    type="tel"
                    value={createForm.phone_number}
                    onChange={(e) => setCreateForm({ ...createForm, phone_number: e.target.value })}
                    placeholder="e.g. 08012345678"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Gender</label>
                  <select
                    value={createForm.gender}
                    onChange={(e) => setCreateForm({ ...createForm, gender: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Account Status</label>
                  <select
                    value={createForm.account_status}
                    onChange={(e) => setCreateForm({ ...createForm, account_status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="pending">Pending Verification</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">State of Origin</label>
                  <select
                    value={createForm.state_of_origin}
                    onChange={(e) => setCreateForm({ ...createForm, state_of_origin: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
                  >
                    <option value="">Select state...</option>
                    {NIGERIAN_STATES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Occupation</label>
                  <input
                    type="text"
                    value={createForm.occupation}
                    onChange={(e) => setCreateForm({ ...createForm, occupation: e.target.value })}
                    placeholder="e.g. Software Engineer"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                  />
                </div>
              </div>

              <p className="rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600">
                No password is set by the administrator. A secure password setup link is generated for the member.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createBusy}
                  className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  {createBusy ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Suspend Member Modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <h3 className="text-base font-bold text-navy-900">
              Suspend {suspendTarget.first_name} {suspendTarget.last_name}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Suspending this account blocks login while preserving all member and financial records.
            </p>
            <form onSubmit={handleSuspendConfirm} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Suspension Reason *</label>
                <textarea
                  rows={3}
                  required
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Explain why this account is being suspended..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-navy-900"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSuspendTarget(null);
                    setSuspendReason('');
                  }}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {actionBusy ? 'Suspending...' : 'Confirm Suspension'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Member Modal (Super Admin Only) */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <h3 className="text-base font-bold text-rose-700">
              Delete Member Account
            </h3>
            <p className="mt-1 break-words [overflow-wrap:anywhere] text-xs text-slate-600">
              You are about to permanently delete <strong>{deleteTarget.first_name} {deleteTarget.last_name}</strong> ({deleteTarget.email}).
              Authentication access will be revoked and personal details anonymized, while historical financial and contribution records remain intact.
            </p>
            <form onSubmit={handleDeleteConfirm} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Deletion Reason *</label>
                <input
                  type="text"
                  required
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="e.g. Duplicate account or member request"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Type member email (<strong>{deleteTarget.email}</strong>) to confirm *
                </label>
                <input
                  type="text"
                  required
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder={deleteTarget.email}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-600"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDeleteTarget(null);
                    setDeleteConfirmText('');
                    setDeleteReason('');
                  }}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {actionBusy ? 'Deleting...' : 'Permanently Delete'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Permissions Modal (Super Admin Only) */}
      {permTarget && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <h3 className="text-base font-bold text-navy-900">
              Permissions for {permTarget.first_name} {permTarget.last_name}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Role: <span className="font-semibold capitalize">{(rolesMap[permTarget.id] || 'member').replace('_', ' ')}</span>
            </p>
            <form onSubmit={handleSavePermissions} className="mt-4 space-y-2.5">
              {PERMISSION_OPTIONS.map((opt) => (
                <label key={opt.key} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-medium text-navy-900">{opt.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(permDraft[opt.key])}
                    onChange={(e) => setPermDraft({ ...permDraft, [opt.key]: e.target.checked })}
                    className="h-4 w-4 accent-navy-900"
                  />
                </label>
              ))}
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setPermTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  {actionBusy ? 'Saving...' : 'Save Permissions'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Copyable Link Modal */}
      {generatedLinkModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <h3 className="text-base font-bold text-navy-900">{generatedLinkModal.title}</h3>
            <p className="mt-1 text-xs text-slate-500">{generatedLinkModal.subtitle}</p>
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <input
                type="text"
                readOnly
                value={generatedLinkModal.url}
                className="w-full bg-transparent text-xs text-navy-900 outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(generatedLinkModal.url);
                  setCopiedLink(true);
                  toast.success('Link copied to clipboard.');
                  setTimeout(() => setCopiedLink(false), 2000);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-navy-900 px-3 py-1.5 text-[11px] font-bold text-white"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedLink ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {generatedLinkModal.email && (
                  <a
                    href={`mailto:${encodeURIComponent(generatedLinkModal.email)}?subject=${encodeURIComponent('Invitation to Join PSSMx Expols (2014 Set)')}&body=${encodeURIComponent(`Hello,\n\nYou have been invited to join the PSSMx Expols (2014 Set) Alumni Portal.\n\nComplete your registration here:\n${generatedLinkModal.url}\n`)}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-navy-900 bg-white px-3 py-1.5 text-xs font-bold text-navy-900 hover:bg-slate-50"
                  >
                    <MailPlus className="h-3.5 w-3.5 text-gold-600" />
                    <span>Open Email App</span>
                  </a>
                )}
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`You have been invited to join the PSSMx Expols (2014 Set) Alumni Portal! Complete your registration here: ${generatedLinkModal.url}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <span>Share on WhatsApp</span>
                </a>
              </div>
              <button
                type="button"
                onClick={() => setGeneratedLinkModal(null)}
                className="rounded-xl border border-slate-200 px-4 py-1.5 text-xs font-semibold text-slate-700"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contribution History Modal */}
      {historyMember && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">
                Contribution History — {historyMember.first_name} {historyMember.last_name}
              </h3>
              <button type="button" onClick={() => setHistoryMember(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            {memberHistory.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No contribution records found for this member.
              </p>
            ) : (
              <div className="space-y-2">
                {memberHistory.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-bold text-navy-900">
                        {h.year}-{String(h.month).padStart(2, '0')}
                      </span>
                      <span className="ml-2 text-slate-500">({formatNaira(h.amount)})</span>
                    </div>
                    <StatusBadge status={h.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(restoreTarget)}
        title="Restore Suspended Account"
        message={
          restoreTarget
            ? `Restore ${restoreTarget.first_name} ${restoreTarget.last_name}'s account to active status? They will regain platform access immediately.`
            : ''
        }
        confirmLabel="Restore Account"
        loading={actionBusy}
        onConfirm={handleRestoreConfirm}
        onCancel={() => setRestoreTarget(null)}
      />

      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Revoke Member Invitation"
        message={
          revokeTarget
            ? `Revoke the pending invitation for ${revokeTarget.email}? The registration link will stop working.`
            : ''
        }
        confirmLabel="Revoke Invitation"
        variant="danger"
        onConfirm={() => revokeTarget && handleInviteAction(revokeTarget.id, 'revoke')}
        onCancel={() => setRevokeTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteInviteTargets?.length)}
        title={
          deleteInviteTargets?.length === 1
            ? 'Delete Member Invitation?'
            : `Delete ${deleteInviteTargets?.length || 0} Invitations?`
        }
        message={
          deleteInviteTargets?.length === 1
            ? `Permanently delete the invitation for "${deleteInviteTargets[0].email}"? This cannot be undone.`
            : `Permanently delete ${deleteInviteTargets?.length || 0} selected invitations? Any pending links among them will stop working.`
        }
        confirmLabel={
          deleteInviteTargets?.length === 1
            ? 'Delete Invitation'
            : `Delete ${deleteInviteTargets?.length || 0} Invitations`
        }
        variant="danger"
        loading={actionBusy}
        onConfirm={handleDeleteInvitationsConfirm}
        onCancel={() => setDeleteInviteTargets(null)}
      />

      {/* Bulk Delete Members Modal (Super Admin Only) */}
      {bulkDeleteMembersOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <h3 className="text-base font-bold text-rose-700">
              Delete {selectedMemberIds.length} Selected Member Account{selectedMemberIds.length === 1 ? '' : 's'}
            </h3>
            <p className="mt-1 break-words [overflow-wrap:anywhere] text-xs text-slate-600">
              You are about to permanently delete <strong>{selectedMemberIds.length}</strong> selected member account{selectedMemberIds.length === 1 ? '' : 's'}. Authentication access will be revoked and personal details anonymized, while historical financial and contribution records remain intact.
            </p>
            <form onSubmit={handleBulkDeleteMembersConfirm} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Deletion Reason *</label>
                <input
                  type="text"
                  required
                  value={bulkDeleteReason}
                  onChange={(e) => setBulkDeleteReason(e.target.value)}
                  placeholder="e.g. Removing duplicate or test accounts"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Type <strong>DELETE</strong> to confirm *
                </label>
                <input
                  type="text"
                  required
                  value={bulkDeleteConfirmText}
                  onChange={(e) => setBulkDeleteConfirmText(e.target.value)}
                  placeholder="Type DELETE"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-600"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setBulkDeleteMembersOpen(false);
                    setBulkDeleteReason('');
                    setBulkDeleteConfirmText('');
                  }}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {actionBusy ? 'Deleting...' : `Delete ${selectedMemberIds.length} Account${selectedMemberIds.length === 1 ? '' : 's'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
