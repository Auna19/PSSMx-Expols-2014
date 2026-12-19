'use client';

import { useEffect, useState } from 'react';
import { Calendar, MapPin, Plus, Video, X } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { formatDateTime } from '@/lib/formatters';
import { useToast } from '@/components/ui/ToastProvider';

export default function EventsPage() {
  const { profile, role } = useProfile();
  const toast = useToast();
  const isAdmin = ['super_admin', 'admin'].includes(role);
  const [events, setEvents] = useState([]);
  const [myRsvps, setMyRsvps] = useState({});
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [location, setLocation] = useState('');
  const [isVirtual, setIsVirtual] = useState(false);
  const [meetingLink, setMeetingLink] = useState('');

  const load = async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const { data } = await supabase
      .from('events')
      .select('*, attendance:event_attendance(member_id, status)')
      .order('event_date', { ascending: true });
    setEvents(data || []);

    if (profile?.id && data) {
      const map = {};
      for (const ev of data) {
        const mine = (ev.attendance || []).find((a) => a.member_id === profile.id);
        if (mine) map[ev.id] = mine.status;
      }
      setMyRsvps(map);
    }
  };

  useEffect(() => {
    load();
  }, [profile?.id]);

  const handleRsvp = async (eventId, status) => {
    if (!profile?.id) return;
    const supabase = createClient();
    await supabase.from('event_attendance').upsert(
      { event_id: eventId, member_id: profile.id, status },
      { onConflict: 'event_id,member_id' }
    );
    toast.success('RSVP updated.');
    await load();
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const supabase = createClient();
    await supabase.from('events').insert({
      title: title.trim(),
      description: description.trim(),
      event_date: eventDate,
      location: location.trim(),
      is_virtual: isVirtual,
      meeting_link: meetingLink.trim() || null,
      created_by: profile?.id,
    });
    setModalOpen(false);
    setTitle('');
    setDescription('');
    setEventDate('');
    setLocation('');
    toast.success('Event created.');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Alumni Events &amp; Reunions</h1>
          <p className="text-xs text-slate-500">
            Stay updated on upcoming reunions, virtual meetings, and chapter hangouts.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-navy-800"
          >
            <Plus className="h-4 w-4" />
            <span>Create Event</span>
          </button>
        )}
      </div>

      {events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
          No upcoming events scheduled yet.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {events.map((ev) => {
            const attendingCount = (ev.attendance || []).filter((a) => a.status === 'attending').length;
            const currentRsvp = myRsvps[ev.id];
            return (
              <div
                key={ev.id}
                className="motion-card flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-gold-400/60 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-900/5 px-3 py-1 text-xs font-semibold text-navy-900">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDateTime(ev.event_date)}
                    </span>
                    <span className="text-xs font-semibold text-emerald-700">
                      {attendingCount} Attending
                    </span>
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-navy-900">{ev.title}</h3>
                  {ev.description && (
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">{ev.description}</p>
                  )}
                  <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                    {ev.is_virtual ? <Video className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}
                    <span>{ev.location || (ev.is_virtual ? 'Online Meeting' : 'TBA')}</span>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                  {[
                    { key: 'attending', label: 'Attending' },
                    { key: 'maybe', label: 'Maybe' },
                    { key: 'not_attending', label: 'Not Attending' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleRsvp(ev.id, opt.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        currentRsvp === opt.key
                          ? 'bg-navy-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">Schedule New Event</h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Event Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 2014 Set Annual Reunion"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Date &amp; Time *</label>
                <input
                  type="datetime-local"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Location / Venue</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Abuja Continental Hotel or Zoom"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={isVirtual}
                  onChange={(e) => setIsVirtual(e.target.checked)}
                />
                <span>Virtual Event</span>
              </label>
              {isVirtual && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Meeting Link</label>
                  <input
                    type="url"
                    value={meetingLink}
                    onChange={(e) => setMeetingLink(e.target.value)}
                    placeholder="https://meet.google.com/..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Event agenda and details..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  className="rounded-xl bg-navy-900 px-6 py-2.5 text-xs font-bold text-white hover:bg-navy-800"
                >
                  Create Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
