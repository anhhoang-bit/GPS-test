import { useEffect, useRef, useState } from 'react';
import {
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Send,
} from 'lucide-react';
import type { GroundedPlace, GuideMessage, UserProfile } from '../types/roamline';

interface LocalGuideViewProps {
  userProfile: UserProfile;
  messages: GuideMessage[];
  onAppendMessage: (msg: GuideMessage) => void;
}

const QUICK_PROMPTS = [
  'Best specialty coffee shops with outdoor seating nearby',
  'Scenic running trails or parks to meet friends near me',
  'Indie record stores or bookshops for a casual hangout',
  'Top casual street food spots around my current location',
];

export function LocalGuideView({
  userProfile,
  messages,
  onAppendMessage,
}: LocalGuideViewProps) {
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [quickPlaces, setQuickPlaces] = useState<GroundedPlace[]>([]);
  const [quickSummary, setQuickSummary] = useState<string>('');
  const [isScouting, setIsScouting] = useState(false);
  const [scoutError, setScoutError] = useState<string | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages.length, isLoading]);

  const sendMessageToGuide = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isLoading) return;

    const nowLabel = new Date().toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });

    const userTurn: GuideMessage = {
      id: `guide_u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestampLabel: nowLabel,
    };

    const priorHistory = messages
      .filter((m) => !m.isError)
      .map((m) => ({ role: m.role, text: m.text }));

    onAppendMessage(userTurn);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          history: priorHistory,
          message: trimmed,
          lat: userProfile.lat,
          lng: userProfile.lng,
          hobbies: userProfile.hobbies,
          locationLabel: userProfile.locationLabel,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Could not reach Roamline Guide.');
      }

      onAppendMessage({
        id: `guide_m_${Date.now()}`,
        role: 'model',
        text: data.reply || 'Here are a few local recommendations.',
        places: Array.isArray(data.places) ? data.places : [],
        timestampLabel: new Date().toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
        }),
      });
    } catch (err: any) {
      onAppendMessage({
        id: `guide_err_${Date.now()}`,
        role: 'model',
        text: err?.message || 'Unable to load local guide recommendations right now.',
        timestampLabel: new Date().toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
        }),
        isError: true,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickScout = async (category: string) => {
    if (isScouting) return;
    setIsScouting(true);
    setScoutError(null);
    try {
      const response = await fetch('/api/gemini/nearby-places', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          lat: userProfile.lat,
          lng: userProfile.lng,
          locationLabel: userProfile.locationLabel,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Could not fetch nearby places.');
      }
      setQuickSummary(data.summary || '');
      setQuickPlaces(Array.isArray(data.places) ? data.places : []);
    } catch (err: any) {
      setScoutError(err?.message || 'Unable to fetch grounded places right now.');
    } finally {
      setIsScouting(false);
    }
  };

  return (
    <section
      aria-label="Local Hangout Guide with Google Maps Grounding"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Local Hangout Guide
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Ask for real nearby meetup spots around {userProfile.locationLabel} — grounded in live Google Maps data.
          </p>
        </div>
        <div className="text-xs text-slate-500 font-mono tabular-nums">
          GPS: {userProfile.lat.toFixed(4)}, {userProfile.lng.toFixed(4)}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Main Multi-turn Conversational Thread (8 cols) */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col min-h-[540px]">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-blue-700 text-white flex items-center justify-center">
                <Compass className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Roamline Concierge
                </h2>
                <p className="text-xs text-slate-500">
                  Multi-turn hangout planner · Maps Grounded
                </p>
              </div>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {messages.length} {messages.length === 1 ? 'turn' : 'turns'}
            </span>
          </div>

          <div
            ref={threadRef}
            data-testid="guide-chat-thread"
            className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[430px] bg-[#F8F9FA]/50"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] sm:max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? 'bg-slate-900 text-white rounded-br-sm'
                        : msg.isError
                        ? 'bg-rose-50 border border-rose-200 text-rose-800 rounded-bl-sm'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                    }`}
                  >
                    <p>{msg.text}</p>

                    {msg.places && msg.places.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                        <p className="text-xs font-semibold text-slate-700">
                          Google Maps Sources
                        </p>
                        <ul className="space-y-1.5">
                          {msg.places.map((place) => (
                            <li key={place.uri} className="text-xs">
                              <a
                                href={place.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
                              >
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                <span>{place.title}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                              {place.reviewSnippets.length > 0 && (
                                <p className="text-[11px] text-slate-500 pl-5 mt-0.5 line-clamp-2">
                                  “{place.reviewSnippets[0]}”
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400 mt-1 px-1 tabular-nums">
                    {msg.timestampLabel}
                  </span>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex items-center gap-2 text-xs text-slate-500 px-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                <span>Checking live Google Maps spots near {userProfile.locationLabel}...</span>
              </div>
            )}
          </div>

          {/* Suggested Prompts */}
          <div className="px-4 pt-3 pb-1 bg-white border-t border-slate-100 flex items-center gap-2 overflow-x-auto">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={isLoading}
                onClick={() => sendMessageToGuide(q)}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessageToGuide(input);
            }}
            className="p-4 bg-white flex items-center gap-2"
          >
            <input
              type="text"
              aria-label="Ask Roamline Local Guide"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask about cafes, trails, or meetup spots near ${userProfile.locationLabel}...`}
              className="flex-1 min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white text-sm font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>Ask</span>
            </button>
          </form>
        </div>

        {/* Right: Quick Hobby Spot Scout (Google Maps Grounded) */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              One-Tap Hobby Scout
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Find real Google Maps verified venues matching your hobbies around {userProfile.locationLabel}.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {userProfile.hobbies.slice(0, 6).map((hobby) => (
              <button
                key={hobby}
                type="button"
                disabled={isScouting}
                onClick={() => handleQuickScout(hobby)}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-800 text-xs font-medium text-slate-800 text-left truncate transition-colors"
              >
                {hobby}
              </button>
            ))}
          </div>

          <div className="flex-1 border-t border-slate-100 pt-4 overflow-y-auto space-y-3">
            {isScouting && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                <span>Scouting nearby venues via Google Maps...</span>
              </div>
            )}

            {scoutError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
                {scoutError}
              </p>
            )}

            {!isScouting && !scoutError && !quickSummary && quickPlaces.length === 0 && (
              <p className="text-xs text-slate-500 leading-relaxed">
                Pick any hobby above to pull up real nearby venues, ratings snippets, and Google Maps links around your live pin.
              </p>
            )}

            {quickSummary && (
              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                {quickSummary}
              </p>
            )}

            {quickPlaces.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-900">
                  Verified Google Maps Links
                </p>
                <ul className="space-y-2">
                  {quickPlaces.map((place) => (
                    <li
                      key={place.uri}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1"
                    >
                      <a
                        href={place.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
                      >
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>{place.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                      {place.reviewSnippets[0] && (
                        <p className="text-[11px] text-slate-500 line-clamp-2">
                          “{place.reviewSnippets[0]}”
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
