'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Briefcase, Mail, MapPin, MessageCircle, Phone, Search, User, X } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { NIGERIAN_STATES } from '@/lib/constants';
import { shouldShowDirectoryField } from '@/lib/preferences';

export default function AlumniDirectoryPage() {
  const { profile } = useProfile();
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState('');
  const [stateOriginFilter, setStateOriginFilter] = useState('');
  const [currentStateFilter, setCurrentStateFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [selectedMember, setSelectedMember] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }

    const load = async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('account_status', 'active')
        .eq('is_deleted', false)
        .order('first_name', { ascending: true });
      setMembers(data || []);
      setLoading(false);
    };

    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const loc = locationFilter.trim().toLowerCase();
    return members.filter((m) => {
      const fullName = [m.first_name, m.middle_name, m.last_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const matchesName =
        !q ||
        (m.first_name || '').toLowerCase().includes(q) ||
        (m.last_name || '').toLowerCase().includes(q) ||
        fullName.includes(q);
      const showLoc = shouldShowDirectoryField(m.privacy_settings, 'location');
      const matchesOrigin = !stateOriginFilter || (showLoc && m.state_of_origin === stateOriginFilter);
      const matchesCurrent = !currentStateFilter || (showLoc && m.current_state === currentStateFilter);
      const matchesLoc = !loc || (showLoc && (m.current_location || '').toLowerCase().includes(loc));
      return matchesName && matchesOrigin && matchesCurrent && matchesLoc;
    });
  }, [members, search, stateOriginFilter, currentStateFilter, locationFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Alumni Directory</h1>
        <p className="text-xs text-slate-500">
          Connect with verified classmates from the 2014 Set across Nigeria and the diaspora.
        </p>
      </div>

      {/* Search & Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-navy-700"
          />
        </div>
        <select
          value={stateOriginFilter}
          onChange={(e) => setStateOriginFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-navy-700"
        >
          <option value="">All States of Origin</option>
          {NIGERIAN_STATES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={currentStateFilter}
          onChange={(e) => setCurrentStateFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-navy-700"
        >
          <option value="">All Current States</option>
          {NIGERIAN_STATES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value)}
          placeholder="Filter by city / location..."
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-navy-700"
        />
      </div>

      {/* Grid */}
      {loading ? (
        <p className="py-10 text-center text-xs text-slate-500">Loading alumni directory...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
          No classmates match your current search filters.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((m) => {
            const priv = m.privacy_settings || {};
            return (
              <div
                key={m.id}
                onClick={() => setSelectedMember(m)}
                className="motion-card group cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-gold-400/60 hover:shadow-md"
              >
                <div className="flex items-center gap-3.5">
                  {m.avatar_url ? (
                    <img
                      src={m.avatar_url}
                      alt={m.first_name}
                      className="h-14 w-14 rounded-full object-cover ring-2 ring-slate-100 transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-900 text-lg font-bold text-white">
                      {m.first_name?.[0]}
                      {m.last_name?.[0]}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-navy-900">
                      {m.first_name} {m.middle_name ? `${m.middle_name} ` : ''}
                      {m.last_name}
                    </h3>
                    {shouldShowDirectoryField(priv, 'occupation') && m.occupation && (
                      <p className="truncate text-xs text-slate-600">{m.occupation}</p>
                    )}
                    {shouldShowDirectoryField(priv, 'location') && (
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                        <MapPin className="h-3 w-3" />
                        <span>
                          {m.current_location || '—'}, {m.current_state || '—'}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Member Detail Modal */}
      {selectedMember && (
        <div
          onClick={() => setSelectedMember(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-4">
                {selectedMember.avatar_url ? (
                  <img
                    src={selectedMember.avatar_url}
                    alt={selectedMember.first_name}
                    className="h-16 w-16 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-navy-900 text-xl font-bold text-white">
                    {selectedMember.first_name?.[0]}
                    {selectedMember.last_name?.[0]}
                  </div>
                )}
                <div>
                  <h2 className="text-lg font-bold text-navy-900">
                    {selectedMember.first_name} {selectedMember.middle_name || ''}{' '}
                    {selectedMember.last_name}
                  </h2>
                  <p className="text-xs font-semibold text-gold-600">
                    PSS Minna • Class of {selectedMember.graduation_set || '2014'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-xs text-slate-700">
              {shouldShowDirectoryField(selectedMember.privacy_settings, 'occupation') &&
                (selectedMember.occupation || selectedMember.company) && (
                  <div className="flex items-center gap-2.5">
                    <Briefcase className="h-4 w-4 text-slate-400" />
                    <span>
                      {selectedMember.occupation}
                      {selectedMember.company ? ` at ${selectedMember.company}` : ''}
                    </span>
                  </div>
                )}

              {shouldShowDirectoryField(selectedMember.privacy_settings, 'location') && (
                <div className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 text-slate-400" />
                  <span>
                    Resides in {selectedMember.current_location || '—'}, {selectedMember.current_state || '—'} •
                    Origin: {selectedMember.lga || '—'}, {selectedMember.state_of_origin || '—'}
                  </span>
                </div>
              )}

              {shouldShowDirectoryField(selectedMember.privacy_settings, 'phone') &&
                selectedMember.phone_number && (
                  <div className="flex items-center gap-2.5">
                    <Phone className="h-4 w-4 text-slate-400" />
                    <span>Phone: {selectedMember.phone_number}</span>
                  </div>
                )}

              {shouldShowDirectoryField(selectedMember.privacy_settings, 'whatsapp') &&
                selectedMember.whatsapp_number && (
                  <div className="flex items-center gap-2.5">
                    <User className="h-4 w-4 text-emerald-600" />
                    <span>WhatsApp: {selectedMember.whatsapp_number}</span>
                  </div>
                )}

              {shouldShowDirectoryField(selectedMember.privacy_settings, 'email') && selectedMember.email && (
                <div className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 text-slate-400" />
                  <span>{selectedMember.email}</span>
                </div>
              )}

              {selectedMember.bio && (
                <div className="mt-4 rounded-xl bg-slate-50 p-3.5 text-slate-600">
                  <p className="font-semibold text-navy-900 mb-1">Biography</p>
                  <p className="leading-relaxed">{selectedMember.bio}</p>
                </div>
              )}

              {selectedMember.id !== profile?.id && (
                <div className="flex justify-end pt-3">
                  <Link
                    href={`/dashboard/chat?dm=${selectedMember.id}`}
                    className="motion-btn inline-flex items-center justify-center gap-2 rounded-xl bg-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-navy-800"
                  >
                    <MessageCircle className="h-4 w-4 text-gold-400" />
                    <span>Send Private Message</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
