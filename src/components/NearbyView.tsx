import { useState } from 'react';
import {
  MapPin,
  MessageCircle,
  Search,
  SlidersHorizontal,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import type { UserProfile } from '../types/roamline';
import { filterAndSortPeople } from '../utils/matching';
import type { NearbyPerson } from '../types/roamline';
import { HOBBY_OPTIONS, LIFESTYLE_OPTIONS } from '../data/seedData';
import { Avatar } from './Avatar';

interface NearbyViewProps {
  userProfile: UserProfile;
  people: NearbyPerson[];
  onToggleFriend: (personId: string) => void;
  onOpenChat: (personId: string) => void;
  onStartVideoCall: (personId: string) => void;
  onLocateOnMap: (personId: string) => void;
  onEditProfile: () => void;
}

export function NearbyView({
  userProfile,
  people,
  onToggleFriend,
  onOpenChat,
  onStartVideoCall,
  onLocateOnMap,
  onEditProfile,
}: NearbyViewProps) {
  const [selectedHobby, setSelectedHobby] = useState<string>('All');
  const [selectedLifestyle, setSelectedLifestyle] = useState<string>('All');
  const [maxDistanceKm, setMaxDistanceKm] = useState<number>(15);
  const [onlyFriends, setOnlyFriends] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'match' | 'distance'>('match');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredPeople = filterAndSortPeople(
    people,
    { lat: userProfile.lat, lng: userProfile.lng },
    userProfile.hobbies,
    userProfile.lifestyle,
    {
      hobby: selectedHobby,
      lifestyle: selectedLifestyle,
      maxDistanceKm,
      onlyFriends,
      searchQuery,
      sortBy,
    }
  );

  const featuredHobbies = ['All', ...HOBBY_OPTIONS.slice(0, 6)];

  return (
    <section
      aria-label="Nearby Hobby & Lifestyle Discovery"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6"
    >
      {/* Header & User Match Profile Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Nearby People Who Share Your Rhythm
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Matching on your lifestyle ({userProfile.lifestyle}) and hobbies:{' '}
            {userProfile.hobbies.join(' · ')}
          </p>
        </div>

        <button
          type="button"
          onClick={onEditProfile}
          className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 inline-flex items-center gap-2 self-start md:self-auto whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal className="w-4 h-4 text-blue-700" />
          <span>Edit My Hobbies</span>
        </button>
      </div>

      {/* Filter Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Hobby segmented filter tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {featuredHobbies.map((hobby) => (
              <button
                key={hobby}
                type="button"
                onClick={() => setSelectedHobby(hobby)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedHobby === hobby
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {hobby}
              </button>
            ))}
          </div>

          {/* Search input */}
          <div className="relative w-full lg:w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Search nearby people"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, hobby, or spot..."
              className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
              <span>Lifestyle</span>
              <select
                aria-label="Filter by lifestyle"
                value={selectedLifestyle}
                onChange={(e) => setSelectedLifestyle(e.target.value)}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
              >
                <option value="All">All Lifestyles</option>
                {LIFESTYLE_OPTIONS.map((life) => (
                  <option key={life} value={life}>
                    {life}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
              <span>Within</span>
              <select
                aria-label="Maximum distance"
                value={maxDistanceKm}
                onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 tabular-nums"
              >
                <option value={2}>2 km</option>
                <option value={5}>5 km</option>
                <option value={15}>15 km</option>
                <option value={50}>50 km</option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => setOnlyFriends((prev) => !prev)}
              aria-pressed={onlyFriends}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                onlyFriends
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Friends Only
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 tabular-nums">
              {filteredPeople.length} {filteredPeople.length === 1 ? 'person' : 'people'}
            </span>
            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setSortBy('match')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  sortBy === 'match'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Best Match
              </button>
              <button
                type="button"
                onClick={() => setSortBy('distance')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  sortBy === 'distance'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Closest
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {filteredPeople.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <p className="font-display text-base font-semibold text-slate-900">
            No nearby matches for these filters
          </p>
          <p className="text-sm text-slate-500">
            Try expanding your distance radius or clearing a hobby filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedHobby('All');
              setSelectedLifestyle('All');
              setMaxDistanceKm(50);
              setOnlyFriends(false);
              setSearchQuery('');
            }}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredPeople.map((person) => (
            <article
              key={person.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={person.avatarUrl}
                      name={person.displayName}
                      initials={person.initials}
                      accentTone={person.accentTone}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-bold text-slate-900 truncate">
                        {person.displayName}
                      </h2>
                      <p className="text-xs text-slate-500 truncate">
                        {person.distanceLabel} away · {person.locationLabel}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-semibold text-blue-700 tabular-nums">
                      {person.match.score}%
                    </div>
                    <div className="text-[11px] text-slate-400">match</div>
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed">{person.bio}</p>

                {/* Unboxed metadata (Zero-Pill discipline) */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <div>
                    <span className="font-medium text-slate-900">{person.lifestyle}</span>
                    <span className="mx-1.5 text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span>Mood: {person.moodTag}</span>
                    <span className="mx-1.5 text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span>{person.lastSeenLabel}</span>
                  </div>
                  <div className="text-slate-600">
                    {person.hobbies.map((hobby, idx) => {
                      const isShared = person.match.sharedHobbies.includes(hobby);
                      return (
                        <span key={hobby}>
                          {idx > 0 && (
                            <span className="mx-1.5 text-slate-300" aria-hidden="true">
                              ·
                            </span>
                          )}
                          <span className={isShared ? 'font-semibold text-blue-700' : ''}>
                            {hobby}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onToggleFriend(person.id)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    person.isFriend
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                      : 'bg-blue-700 text-white hover:bg-blue-800'
                  }`}
                >
                  {person.isFriend ? (
                    <>
                      <Users className="w-3.5 h-3.5" />
                      <span>Friends</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Add Friend</span>
                    </>
                  )}
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Locate ${person.displayName} on map`}
                    onClick={() => onLocateOnMap(person.id)}
                    className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center transition-colors"
                  >
                    <MapPin className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Chat with ${person.displayName}`}
                    onClick={() => onOpenChat(person.id)}
                    className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Video call ${person.displayName}`}
                    onClick={() => onStartVideoCall(person.id)}
                    className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-blue-700 inline-flex items-center justify-center transition-colors"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
