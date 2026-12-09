export type NavTab = 'map' | 'nearby' | 'moments' | 'chat' | 'guide';

export type GpsPrecision = 'exact' | 'neighborhood' | 'ghost';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface NeighborhoodPreset {
  id: string;
  label: string;
  lat: number;
  lng: number;
  weatherTag: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  avatarUrl: string;
  bio: string;
  lifestyle: string;
  hobbies: string[];
  lat: number;
  lng: number;
  locationLabel: string;
  weatherTag: string;
  moodTag: string;
  sharingGps: boolean;
  gpsPrecision: GpsPrecision;
}

export interface NearbyPerson {
  id: string;
  displayName: string;
  avatarUrl: string;
  initials: string;
  accentTone: string;
  bio: string;
  lifestyle: string;
  hobbies: string[];
  lat: number;
  lng: number;
  locationLabel: string;
  weatherTag: string;
  moodTag: string;
  statusNote: string;
  lastSeenLabel: string;
  isFriend: boolean;
  isLiveGps: boolean;
}

export interface StickerPlacement {
  id: string;
  stickerId: string;
  label: string;
  emoji: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
}

export interface PhotoFilterOption {
  id: string;
  name: string;
  cssFilter: string;
}

export interface StickerPreset {
  id: string;
  label: string;
  emoji: string;
  bgClass: string;
}

export interface MomentPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  imageUrl: string;
  caption: string;
  filterName: string;
  filterCss: string;
  stickers: StickerPlacement[];
  locationTag: string;
  weatherTag: string;
  moodTag: string;
  lat: number;
  lng: number;
  createdAtLabel: string;
  createdAtMs: number;
  likes: number;
  likedByMe?: boolean;
  visibility: 'public' | 'friends';
}

export interface DirectMessage {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  text: string;
  kind: 'text' | 'moment' | 'gps';
  timestampLabel: string;
  createdAtMs: number;
  momentImageUrl?: string;
  gpsCoords?: Coordinates;
  gpsLabel?: string;
}

export interface GroundedPlace {
  title: string;
  uri: string;
  reviewSnippets: string[];
}

export interface GuideMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  places?: GroundedPlace[];
  timestampLabel: string;
  isError?: boolean;
}

export interface LiveUpdateItem {
  id: string;
  type: 'gps' | 'moment' | 'friend';
  actorName: string;
  summary: string;
  locationLabel: string;
  timestampLabel: string;
  targetId?: string;
  lat?: number;
  lng?: number;
}
