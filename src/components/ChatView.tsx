import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  MapPin,
  Send,
  Video,
} from 'lucide-react';
import type { DirectMessage, UserProfile } from '../types/roamline';
import type { EnrichedNearbyPerson } from '../utils/matching';
import { Avatar } from './Avatar';

interface ChatViewProps {
  userProfile: UserProfile;
  people: EnrichedNearbyPerson[];
  activePersonId: string | null;
  messagesByPerson: Record<string, DirectMessage[]>;
  onSelectPerson: (personId: string) => void;
  onSendMessage: (
    personId: string,
    text: string,
    kind?: 'text' | 'gps' | 'moment',
    extra?: { gpsLabel?: string; momentImageUrl?: string }
  ) => void;
  onStartVideoCall: (personId: string) => void;
  onOpenSnapModal: () => void;
}

export function ChatView({
  userProfile,
  people,
  activePersonId,
  messagesByPerson,
  onSelectPerson,
  onSendMessage,
  onStartVideoCall,
  onOpenSnapModal,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const chatList = [...people].sort((a, b) => {
    if (a.isFriend !== b.isFriend) return a.isFriend ? -1 : 1;
    return a.distanceKm - b.distanceKm;
  });

  const activePerson =
    chatList.find((p) => p.id === activePersonId) || chatList[0] || null;

  const activeMessages = activePerson ? messagesByPerson[activePerson.id] || [] : [];

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeMessages.length, activePerson?.id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePerson || !draft.trim()) return;
    onSendMessage(activePerson.id, draft.trim(), 'text');
    setDraft('');
  };

  const handleShareGpsPin = () => {
    if (!activePerson) return;
    onSendMessage(
      activePerson.id,
      `Shared my live GPS pin at ${userProfile.locationLabel} (${userProfile.lat.toFixed(4)}, ${userProfile.lng.toFixed(4)})`,
      'gps',
      { gpsLabel: userProfile.locationLabel }
    );
  };

  return (
    <section
      aria-label="Friend Chat & Video Calls"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6"
    >
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
        {/* Left: Conversation List */}
        <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
          <div className="p-4 border-b border-slate-100">
            <h1 className="font-display text-lg font-bold text-slate-900">Messages</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Chat, drop your GPS pin, or start a live video call.
            </p>
          </div>

          <div className="divide-y divide-slate-100 overflow-y-auto max-h-[240px] lg:max-h-[540px]">
            {chatList.map((person) => {
              const msgs = messagesByPerson[person.id] || [];
              const lastMsg = msgs[msgs.length - 1];
              const isActive = activePerson?.id === person.id;

              return (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => onSelectPerson(person.id)}
                  className={`w-full text-left p-4 flex items-start gap-3 transition-colors ${
                    isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <Avatar
                    src={person.avatarUrl}
                    name={person.displayName}
                    initials={person.initials}
                    accentTone={person.accentTone}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {person.displayName}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {lastMsg ? lastMsg.timestampLabel : person.distanceLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {person.isFriend ? 'Friend' : 'Nearby match'} · {person.distanceLabel}
                    </p>
                    <p className="text-xs text-slate-600 truncate mt-1">
                      {lastMsg ? lastMsg.text : person.statusNote}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: Active Thread */}
        <div className="lg:col-span-8 flex flex-col bg-[#F8F9FA]/50">
          {activePerson ? (
            <>
              {/* Thread Header */}
              <div className="p-4 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    src={activePerson.avatarUrl}
                    name={activePerson.displayName}
                    initials={activePerson.initials}
                    accentTone={activePerson.accentTone}
                    size="md"
                  />
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-slate-900 truncate">
                      {activePerson.displayName}
                    </h2>
                    <p className="text-xs text-slate-500 truncate">
                      {activePerson.locationLabel} · {activePerson.distanceLabel} away ·{' '}
                      {activePerson.moodTag}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onStartVideoCall(activePerson.id)}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                >
                  <Video className="w-4 h-4" />
                  <span>Video Call</span>
                </button>
              </div>

              {/* Scrollable Messages */}
              <div
                ref={scrollRef}
                data-testid="chat-thread"
                className="flex-1 p-4 sm:p-5 space-y-3.5 overflow-y-auto max-h-[420px]"
              >
                {activeMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-2">
                    <p className="font-display text-sm font-semibold text-slate-800">
                      Start a conversation with {activePerson.displayName}
                    </p>
                    <p className="text-xs text-slate-500 max-w-sm">
                      You share {activePerson.match.sharedHobbies.join(', ') || activePerson.lifestyle}. Say hi or drop your GPS pin to meet up!
                    </p>
                  </div>
                ) : (
                  activeMessages.map((msg) => {
                    const isMe = msg.senderId === 'me' || msg.senderId === userProfile.uid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                            isMe
                              ? 'bg-blue-700 text-white rounded-br-sm'
                              : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                          }`}
                        >
                          {msg.kind === 'gps' && (
                            <div
                              className={`flex items-center gap-1.5 text-xs font-semibold mb-1 ${
                                isMe ? 'text-blue-100' : 'text-blue-700'
                              }`}
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              <span>Live GPS Pin · {msg.gpsLabel || userProfile.locationLabel}</span>
                            </div>
                          )}
                          {msg.momentImageUrl && (
                            <img
                              src={msg.momentImageUrl}
                              alt="Shared instant pic"
                              referrerPolicy="no-referrer"
                              className="rounded-xl mb-2 w-full max-h-52 object-cover"
                            />
                          )}
                          <p>{msg.text}</p>
                        </div>
                        <span className="text-[11px] text-slate-400 mt-1 px-1 tabular-nums">
                          {msg.timestampLabel}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSubmit}
                className="p-3.5 bg-white border-t border-slate-200 flex items-center gap-2"
              >
                <button
                  type="button"
                  onClick={handleShareGpsPin}
                  aria-label="Share my live GPS pin"
                  title="Share my live GPS pin"
                  className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center shrink-0 transition-colors"
                >
                  <MapPin className="w-4 h-4 text-blue-700" />
                </button>
                <button
                  type="button"
                  onClick={onOpenSnapModal}
                  aria-label="Create instant pic"
                  title="Create instant pic"
                  className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center shrink-0 transition-colors"
                >
                  <Camera className="w-4 h-4 text-slate-700" />
                </button>
                <input
                  type="text"
                  aria-label={`Message ${activePerson.displayName}`}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Message ${activePerson.displayName}...`}
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-sm font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-sm text-slate-500">
              Select a friend to start chatting.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
