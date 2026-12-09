import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Camera,
  Compass,
  Image as ImageIcon,
  Map as MapIcon,
  MessageCircle,
  Users,
} from 'lucide-react';
import type {
  DirectMessage,
  GuideMessage,
  LiveUpdateItem,
  MomentPost,
  NavTab,
  NearbyPerson,
  NeighborhoodPreset,
  UserProfile,
} from './types/roamline';
import {
  DEFAULT_USER_PROFILE,
  INITIAL_LIVE_UPDATES,
  INITIAL_MESSAGES,
  INITIAL_MOMENTS,
  INITIAL_NEARBY_PEOPLE,
} from './data/seedData';
import { calculateDistanceKm, calculateMatchScore, formatDistance } from './utils/matching';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import {
  publishMomentToFirestore,
  subscribeNearbyPublicProfiles,
  subscribePublicMoments,
  syncUserProfileToFirestore,
  updateProfilePreferencesInFirestore,
} from './services/firestoreSync';
import { LiveMapView } from './components/LiveMapView';
import { NearbyView } from './components/NearbyView';
import { MomentsFeedView } from './components/MomentsFeedView';
import { ChatView } from './components/ChatView';
import { LocalGuideView } from './components/LocalGuideView';
import { InstantPicModal } from './components/InstantPicModal';
import { VideoCallModal } from './components/VideoCallModal';
import { ProfileModal } from './components/ProfileModal';

const STORAGE_KEY = 'roamline_state_v1';

interface PersistedLocalState {
  userProfile: UserProfile;
  people: NearbyPerson[];
  moments: MomentPost[];
  messagesByPerson: Record<string, DirectMessage[]>;
  liveUpdates: LiveUpdateItem[];
}

function loadLocalState(): PersistedLocalState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedLocalState;
  } catch {
    return null;
  }
}

const INITIAL_GUIDE_MESSAGES: GuideMessage[] = [
  {
    id: 'guide_welcome',
    role: 'model',
    text: 'Hi! I am Roamline Concierge, connected to live Google Maps data. Ask me for nearby specialty coffee patios, scenic running loops, climbing gyms, or casual spots to meet up with friends near your GPS pin.',
    timestampLabel: 'Ready',
  },
];

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof MapIcon }> = [
  { id: 'map', label: 'Map', icon: MapIcon },
  { id: 'nearby', label: 'Nearby', icon: Users },
  { id: 'moments', label: 'Moments', icon: ImageIcon },
  { id: 'chat', label: 'Chat', icon: MessageCircle },
  { id: 'guide', label: 'Guide', icon: Compass },
];

export default function App() {
  const initialLocal = useMemo(() => loadLocalState(), []);

  const [activeTab, setActiveTab] = useState<NavTab>('map');
  const [userProfile, setUserProfile] = useState<UserProfile>(
    initialLocal?.userProfile || DEFAULT_USER_PROFILE
  );
  const [localPeople, setLocalPeople] = useState<NearbyPerson[]>(
    initialLocal?.people || INITIAL_NEARBY_PEOPLE
  );
  const [cloudPeople, setCloudPeople] = useState<NearbyPerson[]>([]);
  const [localMoments, setLocalMoments] = useState<MomentPost[]>(
    initialLocal?.moments || INITIAL_MOMENTS
  );
  const [cloudMoments, setCloudMoments] = useState<MomentPost[]>([]);
  const [messagesByPerson, setMessagesByPerson] = useState<Record<string, DirectMessage[]>>(
    initialLocal?.messagesByPerson || INITIAL_MESSAGES
  );
  const [liveUpdates, setLiveUpdates] = useState<LiveUpdateItem[]>(
    initialLocal?.liveUpdates || INITIAL_LIVE_UPDATES
  );
  const [guideMessages, setGuideMessages] = useState<GuideMessage[]>(INITIAL_GUIDE_MESSAGES);

  const [activeChatPersonId, setActiveChatPersonId] = useState<string | null>('friend_maya');
  const [videoCallPersonId, setVideoCallPersonId] = useState<string | null>(null);
  const [isSnapModalOpen, setIsSnapModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [focusCoords, setFocusCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatusMessage, setGpsStatusMessage] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setUserProfile((prev) => ({
          ...prev,
          uid: user.uid,
          displayName: user.displayName || prev.displayName,
          avatarUrl: user.photoURL || prev.avatarUrl,
        }));
      }
    });
    return unsub;
  }, []);

  // Firestore real-time subscriptions once authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setCloudMoments([]);
      setCloudPeople([]);
      return;
    }

    syncUserProfileToFirestore(userProfile).catch(() => {});

    const unsubMoments = subscribePublicMoments((synced) => {
      setCloudMoments(synced);
    });
    const unsubPeople = subscribeNearbyPublicProfiles((synced) => {
      setCloudPeople(synced);
    });

    return () => {
      unsubMoments();
      unsubPeople();
    };
  }, [authReady, firebaseUser?.uid]);

  // Persist local state changes
  useEffect(() => {
    try {
      const payload: PersistedLocalState = {
        userProfile,
        people: localPeople,
        moments: localMoments,
        messagesByPerson,
        liveUpdates,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues for large custom photos
    }
  }, [userProfile, localPeople, localMoments, messagesByPerson, liveUpdates]);

  // Merge cloud & local people, enriched with live distance & match score
  const allPeople = useMemo(() => {
    const mergedMap = new Map<string, NearbyPerson>();
    localPeople.forEach((p) => mergedMap.set(p.id, p));
    cloudPeople.forEach((p) => {
      if (!mergedMap.has(p.id)) mergedMap.set(p.id, p);
    });
    return Array.from(mergedMap.values());
  }, [localPeople, cloudPeople]);

  const enrichedPeople = useMemo(() => {
    return allPeople.map((person) => {
      const distanceKm = calculateDistanceKm(
        { lat: userProfile.lat, lng: userProfile.lng },
        { lat: person.lat, lng: person.lng }
      );
      const match = calculateMatchScore(
        userProfile.hobbies,
        userProfile.lifestyle,
        person.hobbies,
        person.lifestyle
      );
      return {
        ...person,
        distanceKm,
        distanceLabel: formatDistance(distanceKm),
        match,
      };
    });
  }, [allPeople, userProfile.lat, userProfile.lng, userProfile.hobbies, userProfile.lifestyle]);

  const allMoments = useMemo(() => {
    const seen = new Set<string>();
    const combined: MomentPost[] = [];
    for (const m of [...localMoments, ...cloudMoments]) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        combined.push(m);
      }
    }
    return combined.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [localMoments, cloudMoments]);

  const activeVideoPerson =
    enrichedPeople.find((p) => p.id === videoCallPersonId) || null;

  // Handlers
  const handleToggleSharingGps = () => {
    setUserProfile((prev) => {
      const updated = {
        ...prev,
        sharingGps: !prev.sharingGps,
        gpsPrecision: !prev.sharingGps ? ('exact' as const) : ('ghost' as const),
      };
      if (firebaseUser) {
        syncUserProfileToFirestore(updated).catch(() => {});
      }
      return updated;
    });
  };

  const handleRequestBrowserGps = () => {
    if (!navigator.geolocation) {
      setGpsStatusMessage('Browser geolocation is unavailable; select a neighborhood preset.');
      return;
    }
    setGpsStatusMessage('Locating your live GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(5));
        const lng = Number(position.coords.longitude.toFixed(5));
        setUserProfile((prev) => {
          const updated = {
            ...prev,
            lat,
            lng,
            locationLabel: 'Current GPS Location',
            sharingGps: true,
          };
          if (firebaseUser) {
            syncUserProfileToFirestore(updated).catch(() => {});
          }
          return updated;
        });
        setFocusCoords({ lat, lng });
        setGpsStatusMessage(`Updated live GPS to ${lat.toFixed(4)}, ${lng.toFixed(4)}.`);
      },
      () => {
        setGpsStatusMessage(
          'Location permission was declined. Using your selected neighborhood preset.'
        );
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleSelectNeighborhood = (preset: NeighborhoodPreset) => {
    setUserProfile((prev) => {
      const updated = {
        ...prev,
        lat: preset.lat,
        lng: preset.lng,
        locationLabel: preset.label,
        weatherTag: preset.weatherTag,
      };
      if (firebaseUser) {
        syncUserProfileToFirestore(updated).catch(() => {});
      }
      return updated;
    });
    setFocusCoords({ lat: preset.lat, lng: preset.lng });
    setGpsStatusMessage(`Live GPS centered on ${preset.label}.`);
    setLiveUpdates((prev) => [
      {
        id: `upd_gps_${Date.now()}`,
        type: 'gps',
        actorName: userProfile.displayName,
        summary: `Updated live GPS location to ${preset.label}`,
        locationLabel: preset.label,
        timestampLabel: 'Just now',
        lat: preset.lat,
        lng: preset.lng,
      },
      ...prev.slice(0, 14),
    ]);
  };

  const handleToggleFriend = (personId: string) => {
    setLocalPeople((prev) =>
      prev.map((p) => {
        if (p.id !== personId) return p;
        const nextFriend = !p.isFriend;
        if (nextFriend) {
          setLiveUpdates((u) => [
            {
              id: `upd_fr_${Date.now()}`,
              type: 'friend',
              actorName: p.displayName,
              summary: `Connected as friends (${p.lifestyle})`,
              locationLabel: p.locationLabel,
              timestampLabel: 'Just now',
              targetId: p.id,
              lat: p.lat,
              lng: p.lng,
            },
            ...u.slice(0, 14),
          ]);
        }
        return { ...p, isFriend: nextFriend };
      })
    );
  };

  const handleOpenChat = (personId: string) => {
    setActiveChatPersonId(personId);
    setActiveTab('chat');
  };

  const handleLocateOnMap = (personId: string) => {
    const target = enrichedPeople.find((p) => p.id === personId);
    if (target) {
      setFocusCoords({ lat: target.lat, lng: target.lng });
    }
    setActiveTab('map');
  };

  const handleSendMessage = (
    personId: string,
    text: string,
    kind: 'text' | 'gps' | 'moment' = 'text',
    extra?: { gpsLabel?: string; momentImageUrl?: string }
  ) => {
    const nowLabel = new Date().toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });

    const newMsg: DirectMessage = {
      id: `msg_${Date.now()}`,
      chatId: personId,
      senderId: 'me',
      senderName: userProfile.displayName,
      text,
      kind,
      timestampLabel: nowLabel,
      createdAtMs: Date.now(),
      gpsLabel: extra?.gpsLabel,
      momentImageUrl: extra?.momentImageUrl,
    };

    setMessagesByPerson((prev) => ({
      ...prev,
      [personId]: [...(prev[personId] || []), newMsg],
    }));

    const person = allPeople.find((p) => p.id === personId);
    if (person) {
      window.setTimeout(() => {
        const replyText =
          kind === 'gps'
            ? `Got your pin at ${extra?.gpsLabel || userProfile.locationLabel}! I am just a few minutes away.`
            : `Sounds great! I am near ${person.locationLabel} right now — let's meet up or jump on a quick video call.`;
        const replyMsg: DirectMessage = {
          id: `msg_reply_${Date.now()}`,
          chatId: personId,
          senderId: person.id,
          senderName: person.displayName,
          text: replyText,
          kind: 'text',
          timestampLabel: new Date().toLocaleTimeString([], {
            hour: 'numeric',
            minute: '2-digit',
          }),
          createdAtMs: Date.now(),
        };
        setMessagesByPerson((prev) => ({
          ...prev,
          [personId]: [...(prev[personId] || []), replyMsg],
        }));
      }, 900);
    }
  };

  const handlePublishMoment = (newMoment: MomentPost) => {
    setLocalMoments((prev) => [newMoment, ...prev]);
    setLiveUpdates((prev) => [
      {
        id: `upd_m_${newMoment.id}`,
        type: 'moment',
        actorName: newMoment.authorName,
        summary: `Shared an Instant Pic · ${newMoment.moodTag} · ${newMoment.weatherTag}`,
        locationLabel: newMoment.locationTag,
        timestampLabel: 'Just now',
        targetId: newMoment.id,
        lat: newMoment.lat,
        lng: newMoment.lng,
      },
      ...prev.slice(0, 14),
    ]);
    setFocusCoords({ lat: newMoment.lat, lng: newMoment.lng });
    setActiveTab('moments');

    if (firebaseUser) {
      publishMomentToFirestore(newMoment).catch(() => {});
    }
  };

  const handleToggleLikeMoment = (momentId: string) => {
    setLocalMoments((prev) =>
      prev.map((m) => {
        if (m.id !== momentId) return m;
        const liked = !m.likedByMe;
        return {
          ...m,
          likedByMe: liked,
          likes: liked ? m.likes + 1 : Math.max(0, m.likes - 1),
        };
      })
    );
  };

  const handleSaveProfile = (updated: UserProfile) => {
    setUserProfile(updated);
    if (firebaseUser) {
      updateProfilePreferencesInFirestore(updated).catch(() => {});
    }
  };

  const handleSignInGoogle = async () => {
    try {
      setAuthNotice(null);
      await signInWithGoogle();
    } catch (err: any) {
      setAuthNotice(err?.message || 'Google sign-in popup was closed.');
    }
  };

  const handleSignOutGoogle = async () => {
    await signOutUser();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] text-slate-900 pb-16 md:pb-0">
      {/* Top Bar Contract: 1 Row, 3 Zones separated by gap-8 */}
      <header className="sticky top-0 z-[800] bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 text-left"
          >
            Roamline
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-blue-700 text-slate-950 font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setIsSnapModalOpen(true)}
              className="min-h-[38px] px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Snap Moment</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'map' && (
          <LiveMapView
            userProfile={userProfile}
            people={enrichedPeople}
            moments={allMoments}
            liveUpdates={liveUpdates}
            focusCoords={focusCoords}
            onToggleSharingGps={handleToggleSharingGps}
            onRequestBrowserGps={handleRequestBrowserGps}
            gpsStatusMessage={gpsStatusMessage}
            onSelectNeighborhood={handleSelectNeighborhood}
            onToggleFriend={handleToggleFriend}
            onOpenChat={handleOpenChat}
            onStartVideoCall={(id) => setVideoCallPersonId(id)}
            onOpenSnapModal={() => setIsSnapModalOpen(true)}
            onToggleLikeMoment={handleToggleLikeMoment}
            onEditProfile={() => setIsProfileModalOpen(true)}
          />
        )}

        {activeTab === 'nearby' && (
          <NearbyView
            userProfile={userProfile}
            people={allPeople}
            onToggleFriend={handleToggleFriend}
            onOpenChat={handleOpenChat}
            onStartVideoCall={(id) => setVideoCallPersonId(id)}
            onLocateOnMap={handleLocateOnMap}
            onEditProfile={() => setIsProfileModalOpen(true)}
          />
        )}

        {activeTab === 'moments' && (
          <MomentsFeedView
            moments={allMoments}
            onOpenSnapModal={() => setIsSnapModalOpen(true)}
            onToggleLike={handleToggleLikeMoment}
            onViewOnMap={(moment) => {
              setFocusCoords({ lat: moment.lat, lng: moment.lng });
              setActiveTab('map');
            }}
          />
        )}

        {activeTab === 'chat' && (
          <ChatView
            userProfile={userProfile}
            people={enrichedPeople}
            activePersonId={activeChatPersonId}
            messagesByPerson={messagesByPerson}
            onSelectPerson={setActiveChatPersonId}
            onSendMessage={handleSendMessage}
            onStartVideoCall={(id) => setVideoCallPersonId(id)}
            onOpenSnapModal={() => setIsSnapModalOpen(true)}
          />
        )}

        {activeTab === 'guide' && (
          <LocalGuideView
            userProfile={userProfile}
            messages={guideMessages}
            onAppendMessage={(msg) => setGuideMessages((prev) => [...prev, msg])}
          />
        )}
      </main>

      {/* Quiet Footer with Account & Hobbies settings action */}
      <footer className="hidden md:block border-t border-slate-200 bg-white mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-700">{userProfile.displayName}</span>
            <span aria-hidden="true">·</span>
            <span>{userProfile.lifestyle}</span>
            <span aria-hidden="true">·</span>
            <span>{userProfile.locationLabel}</span>
          </div>
          <div className="flex items-center gap-4">
            {authNotice && <span className="text-rose-600">{authNotice}</span>}
            <button
              type="button"
              onClick={() => setIsProfileModalOpen(true)}
              className="font-medium text-slate-700 hover:text-blue-700 transition-colors"
            >
              {firebaseUser ? 'Account & Hobbies (Synced)' : 'Profile & Cloud Sync'}
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation Bar (56px height -> header + bottom <= 13.5% on 844px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-[800] bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 h-14"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                isActive ? 'text-blue-700 font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <InstantPicModal
        isOpen={isSnapModalOpen}
        userProfile={userProfile}
        onClose={() => setIsSnapModalOpen(false)}
        onPublish={handlePublishMoment}
      />

      <VideoCallModal
        person={activeVideoPerson}
        userLocationLabel={userProfile.locationLabel}
        onClose={() => setVideoCallPersonId(null)}
        onShareGpsInCall={(personId) => {
          handleSendMessage(
            personId,
            `Dropped my live GPS pin from our video call: ${userProfile.locationLabel}`,
            'gps',
            { gpsLabel: userProfile.locationLabel }
          );
        }}
      />

      <ProfileModal
        isOpen={isProfileModalOpen}
        userProfile={userProfile}
        firebaseUser={firebaseUser}
        onClose={() => setIsProfileModalOpen(false)}
        onSaveProfile={handleSaveProfile}
        onSignInGoogle={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
      />
    </div>
  );
}
