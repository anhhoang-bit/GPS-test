import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Camera,
  CloudSun,
  Crosshair,
  Heart,
  MapPin,
  MessageCircle,
  Navigation,
  Radio,
  Smile,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import type {
  LiveUpdateItem,
  MomentPost,
  NeighborhoodPreset,
  UserProfile,
} from '../types/roamline';
import type { EnrichedNearbyPerson } from '../utils/matching';
import { NEIGHBORHOOD_PRESETS } from '../data/seedData';
import { Avatar } from './Avatar';

interface LiveMapViewProps {
  userProfile: UserProfile;
  people: EnrichedNearbyPerson[];
  moments: MomentPost[];
  liveUpdates: LiveUpdateItem[];
  focusCoords: { lat: number; lng: number } | null;
  onToggleSharingGps: () => void;
  onRequestBrowserGps: () => void;
  gpsStatusMessage: string | null;
  onSelectNeighborhood: (preset: NeighborhoodPreset) => void;
  onToggleFriend: (personId: string) => void;
  onOpenChat: (personId: string) => void;
  onStartVideoCall: (personId: string) => void;
  onOpenSnapModal: () => void;
  onToggleLikeMoment: (momentId: string) => void;
  onEditProfile: () => void;
}

type MapLayerFilter = 'all' | 'friends' | 'moments';

export function LiveMapView({
  userProfile,
  people,
  moments,
  liveUpdates,
  focusCoords,
  onToggleSharingGps,
  onRequestBrowserGps,
  gpsStatusMessage,
  onSelectNeighborhood,
  onToggleFriend,
  onOpenChat,
  onStartVideoCall,
  onOpenSnapModal,
  onToggleLikeMoment,
  onEditProfile,
}: LiveMapViewProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [layerFilter, setLayerFilter] = useState<MapLayerFilter>('all');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(
    people[0]?.id ?? null
  );
  const [selectedMomentId, setSelectedMomentId] = useState<string | null>(null);

  const selectedPerson = people.find((p) => p.id === selectedPersonId) || null;
  const selectedMoment = moments.find((m) => m.id === selectedMomentId) || null;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [userProfile.lat, userProfile.lng],
      zoom: 14,
      zoomControl: false,
      attributionControl: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Pan map when user location or explicit focus target changes
  useEffect(() => {
    if (!mapRef.current) return;
    if (focusCoords) {
      mapRef.current.flyTo([focusCoords.lat, focusCoords.lng], 15, { duration: 0.7 });
    }
  }, [focusCoords]);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.flyTo([userProfile.lat, userProfile.lng], 14, { duration: 0.6 });
  }, [userProfile.lat, userProfile.lng]);

  // Render live GPS marker, nearby people markers, and instant pic markers
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    // Accuracy circle around current user
    if (userProfile.sharingGps) {
      L.circle([userProfile.lat, userProfile.lng], {
        radius: 180,
        color: '#2563EB',
        fillColor: '#3B82F6',
        fillOpacity: 0.12,
        weight: 1.5,
      }).addTo(layer);
    }

    // Current user marker
    const userIcon = L.divIcon({
      className: 'roam-pin-wrapper',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);">
          <div style="width:42px;height:42px;border-radius:9999px;border:3px solid #1D4ED8;background:#FFFFFF;box-shadow:0 6px 16px rgba(15,23,42,0.22);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;color:#1D4ED8;overflow:hidden;">
            ${
              userProfile.avatarUrl
                ? `<img src="${userProfile.avatarUrl}" alt="You" style="width:100%;height:100%;object-fit:cover;" />`
                : 'YOU'
            }
          </div>
          <div style="margin-top:3px;padding:2px 7px;border-radius:6px;background:#0F172A;color:#FFFFFF;font-size:10px;font-weight:600;white-space:nowrap;box-shadow:0 2px 6px rgba(15,23,42,0.2);">
            You · ${userProfile.sharingGps ? 'Live' : 'Ghost'}
          </div>
        </div>
      `,
      iconSize: [0, 0],
    });

    L.marker([userProfile.lat, userProfile.lng], { icon: userIcon, zIndexOffset: 500 }).addTo(layer);

    // Nearby friends & people markers
    if (layerFilter === 'all' || layerFilter === 'friends') {
      people.forEach((person) => {
        if (layerFilter === 'friends' && !person.isFriend) return;
        const isSelected = person.id === selectedPersonId && !selectedMomentId;
        const borderCol = isSelected ? '#1D4ED8' : person.isFriend ? '#059669' : '#475569';

        const personIcon = L.divIcon({
          className: 'roam-pin-wrapper',
          html: `
            <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;transform:translate(-50%,-50%);">
              <div style="width:${isSelected ? 44 : 38}px;height:${isSelected ? 44 : 38}px;border-radius:9999px;border:3px solid ${borderCol};background:${person.accentTone};color:#FFFFFF;box-shadow:0 6px 14px rgba(15,23,42,0.18);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;overflow:hidden;">
                ${
                  person.avatarUrl
                    ? `<img src="${person.avatarUrl}" alt="${person.displayName}" style="width:100%;height:100%;object-fit:cover;" />`
                    : person.initials
                }
              </div>
              <div style="margin-top:2px;padding:1px 6px;border-radius:5px;background:#FFFFFF;border:1px solid #CBD5E1;color:#0F172A;font-size:10px;font-weight:600;white-space:nowrap;box-shadow:0 2px 4px rgba(15,23,42,0.08);">
                ${person.displayName.split(' ')[0]} · ${person.distanceLabel}
              </div>
            </div>
          `,
          iconSize: [0, 0],
        });

        const marker = L.marker([person.lat, person.lng], { icon: personIcon }).addTo(layer);
        marker.on('click', () => {
          setSelectedMomentId(null);
          setSelectedPersonId(person.id);
          mapRef.current?.flyTo([person.lat, person.lng], 15, { duration: 0.5 });
        });
      });
    }

    // Instant Pic Moment markers on the map (with smart separation from nearby avatar pins)
    if (layerFilter === 'all' || layerFilter === 'moments') {
      const occupiedPoints = [
        { lat: userProfile.lat, lng: userProfile.lng },
        ...people.map((p) => ({ lat: p.lat, lng: p.lng })),
      ];

      moments.forEach((moment, idx) => {
        const isSelected = moment.id === selectedMomentId;
        const momentIcon = L.divIcon({
          className: 'roam-pin-wrapper',
          html: `
            <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;transform:translate(-50%,-50%);">
              <div style="width:${isSelected ? 52 : 44}px;height:${isSelected ? 52 : 44}px;border-radius:12px;border:3px solid ${isSelected ? '#1D4ED8' : '#FFFFFF'};background:#0F172A;box-shadow:0 8px 18px rgba(15,23,42,0.26);overflow:hidden;position:relative;">
                <img src="${moment.imageUrl}" alt="${moment.locationTag}" style="width:100%;height:100%;object-fit:cover;filter:${moment.filterCss};" />
              </div>
              <div style="margin-top:2px;padding:1px 6px;border-radius:5px;background:#1E293B;color:#F8FAFC;font-size:10px;font-weight:500;white-space:nowrap;">
                ${moment.moodTag}
              </div>
            </div>
          `,
          iconSize: [0, 0],
        });

        let pinLat = moment.lat;
        let pinLng = moment.lng;
        const collides = occupiedPoints.some(
          (pt) => Math.abs(pt.lat - pinLat) < 0.0022 && Math.abs(pt.lng - pinLng) < 0.0028
        );
        if (collides) {
          const angle = ((idx % 4) * Math.PI) / 2 + Math.PI / 4;
          pinLat += Math.sin(angle) * 0.0026;
          pinLng += Math.cos(angle) * 0.0034;
        }
        occupiedPoints.push({ lat: pinLat, lng: pinLng });

        const marker = L.marker([pinLat, pinLng], {
          icon: momentIcon,
          zIndexOffset: 300,
        }).addTo(layer);

        marker.on('click', () => {
          setSelectedPersonId(null);
          setSelectedMomentId(moment.id);
          mapRef.current?.flyTo([pinLat, pinLng], 15, { duration: 0.5 });
        });
      });
    }
  }, [userProfile, people, moments, layerFilter, selectedPersonId, selectedMomentId]);

  const handleSelectUpdate = (update: LiveUpdateItem) => {
    if (update.type === 'moment' && update.targetId) {
      setSelectedPersonId(null);
      setSelectedMomentId(update.targetId);
    } else if (update.targetId) {
      setSelectedMomentId(null);
      setSelectedPersonId(update.targetId);
    }
    if (update.lat && update.lng) {
      mapRef.current?.flyTo([update.lat, update.lng], 15, { duration: 0.6 });
    }
  };

  return (
    <section
      aria-label="Live GPS Map Workspace"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-4"
    >
      {/* GPS Control & Filter Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onToggleSharingGps}
            aria-pressed={userProfile.sharingGps}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
              userProfile.sharingGps
                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Radio className="w-4 h-4" />
            <span>{userProfile.sharingGps ? 'Live GPS Active' : 'Ghost Mode On'}</span>
          </button>

          <button
            type="button"
            onClick={onRequestBrowserGps}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Crosshair className="w-4 h-4 text-blue-700" />
            <span>Use My GPS</span>
          </button>

          <button
            type="button"
            onClick={onEditProfile}
            className="md:hidden min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0"
          >
            Profile
          </button>

          <label className="inline-flex items-center gap-2 text-sm text-slate-600">
            <span className="sr-only">Neighborhood location preset</span>
            <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              aria-label="Jump to neighborhood"
              value={
                NEIGHBORHOOD_PRESETS.find((n) => n.label === userProfile.locationLabel)?.id ||
                'mission-dolores'
              }
              onChange={(e) => {
                const preset = NEIGHBORHOOD_PRESETS.find((n) => n.id === e.target.value);
                if (preset) onSelectNeighborhood(preset);
              }}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {NEIGHBORHOOD_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4">
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            <span>
              {userProfile.lat.toFixed(4)}° N, {Math.abs(userProfile.lng).toFixed(4)}° W
            </span>
            <span className="mx-2 text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-sans text-slate-600">{userProfile.weatherTag}</span>
          </div>

          <div
            role="group"
            aria-label="Map layer filter"
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
          >
            {(
              [
                { id: 'all', label: 'All Live' },
                { id: 'friends', label: 'Friends' },
                { id: 'moments', label: 'Moments' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLayerFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  layerFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {gpsStatusMessage && (
        <div
          role="status"
          className="text-xs text-slate-600 px-1 flex items-center gap-2"
        >
          <Navigation className="w-3.5 h-3.5 text-blue-700" />
          <span>{gpsStatusMessage}</span>
        </div>
      )}

      {/* Main Split: Interactive Map Canvas (Left 8 cols) + Live Pin Detail & Feed (Right 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="relative w-full h-[460px] lg:h-[580px]" data-testid="live-map-surface">
            <div ref={mapContainerRef} className="w-full h-full z-0" />

            {/* Compact floating summary at top-left of map */}
            <div className="absolute top-3 left-3 z-[400] bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-3.5 py-2 shadow-sm pointer-events-auto">
              <p className="text-xs font-semibold text-slate-900 tabular-nums">
                {people.length} nearby · {moments.length} live instant pics
              </p>
              <p className="text-[11px] text-slate-500">
                Click any avatar or photo pin to inspect
              </p>
            </div>
          </div>

          {/* Quick Person Jump Bar under map */}
          <div className="border-t border-slate-200 px-4 py-3 flex items-center gap-2 overflow-x-auto bg-slate-50/70">
            <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0 mr-1">
              Nearby pins:
            </span>
            {people.map((person) => (
              <button
                key={person.id}
                type="button"
                onClick={() => {
                  setSelectedMomentId(null);
                  setSelectedPersonId(person.id);
                  mapRef.current?.flyTo([person.lat, person.lng], 15, { duration: 0.6 });
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 border ${
                  selectedPersonId === person.id && !selectedMomentId
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{person.displayName.split(' ')[0]}</span>
                <span className="opacity-75 font-mono tabular-nums">{person.distanceLabel}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Right Column: Selected Pin Card + Live Updates Stream */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          {/* Selected Moment Card */}
          {selectedMoment && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="relative aspect-[4/3] bg-slate-100">
                <img
                  src={selectedMoment.imageUrl}
                  alt={selectedMoment.caption || selectedMoment.locationTag}
                  referrerPolicy="no-referrer"
                  style={{ filter: selectedMoment.filterCss }}
                  className="w-full h-full object-cover"
                />
                {selectedMoment.stickers.map((st) => (
                  <div
                    key={st.id}
                    style={{ left: `${st.x}%`, top: `${st.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 bg-slate-900/85 text-white text-xs font-medium px-2.5 py-1 rounded-lg shadow-sm whitespace-nowrap pointer-events-none"
                  >
                    {st.emoji} {st.label}
                  </div>
                ))}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-3.5 text-white">
                  <p className="text-xs font-medium opacity-90">
                    {selectedMoment.authorName} · {selectedMoment.createdAtLabel}
                  </p>
                  <p className="text-sm font-medium leading-snug mt-0.5 line-clamp-2">
                    {selectedMoment.caption}
                  </p>
                </div>
              </div>
              <div className="p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                    <MapPin className="w-3.5 h-3.5 text-blue-700" />
                    {selectedMoment.locationTag}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <CloudSun className="w-3.5 h-3.5 text-slate-400" />
                    {selectedMoment.weatherTag}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Smile className="w-3.5 h-3.5 text-slate-400" />
                    {selectedMoment.moodTag}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onToggleLikeMoment(selectedMoment.id)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      selectedMoment.likedByMe
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${selectedMoment.likedByMe ? 'fill-current' : ''}`}
                    />
                    <span className="tabular-nums">{selectedMoment.likes}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenSnapModal}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Drop Your Pic</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Selected Person Card */}
          {selectedPerson && !selectedMoment && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
              <div className="flex items-start gap-3">
                <Avatar
                  src={selectedPerson.avatarUrl}
                  name={selectedPerson.displayName}
                  initials={selectedPerson.initials}
                  accentTone={selectedPerson.accentTone}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900 truncate">
                      {selectedPerson.displayName}
                    </h2>
                    <span className="text-xs font-semibold text-blue-700 font-mono tabular-nums whitespace-nowrap shrink-0">
                      {selectedPerson.match.score}% match
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedPerson.distanceLabel} away · {selectedPerson.locationLabel} ·{' '}
                    {selectedPerson.lastSeenLabel}
                  </p>
                </div>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">
                {selectedPerson.statusNote}
              </p>

              <div className="text-xs text-slate-600 space-y-1.5 pt-2 border-t border-slate-100">
                <div>
                  <span className="font-medium text-slate-900">Lifestyle:</span>{' '}
                  {selectedPerson.lifestyle} · {selectedPerson.moodTag} ·{' '}
                  {selectedPerson.weatherTag}
                </div>
                <div>
                  <span className="font-medium text-slate-900">Hobbies:</span>{' '}
                  {selectedPerson.hobbies.join(' · ')}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenChat(selectedPerson.id)}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartVideoCall(selectedPerson.id)}
                  className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Video className="w-3.5 h-3.5 text-blue-700" />
                  <span>Call</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFriend(selectedPerson.id)}
                  className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    selectedPerson.isFriend
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                      : 'bg-blue-700 text-white hover:bg-blue-800'
                  }`}
                >
                  {selectedPerson.isFriend ? (
                    <>
                      <Users className="w-3.5 h-3.5" />
                      <span>Friends</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Live Map Updates Feed */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex-1 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Live Map Updates
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {liveUpdates.length} recent
              </span>
            </div>

            <div className="divide-y divide-slate-100 mt-1 overflow-y-auto max-h-[290px]">
              {liveUpdates.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectUpdate(item)}
                  className="w-full text-left py-3 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {item.actorName}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {item.timestampLabel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-1">{item.summary}</p>
                  <span className="text-[11px] text-blue-700 font-medium">
                    {item.locationLabel}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
