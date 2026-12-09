import type { Coordinates, NearbyPerson } from '../types/roamline';

const EARTH_RADIUS_KM = 6371;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes great-circle Haversine distance in kilometers between two GPS points.
 */
export function calculateDistanceKm(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

export function formatDistance(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '0 m';
  if (km < 1) {
    const meters = Math.max(20, Math.round((km * 1000) / 10) * 10);
    return `${meters} m`;
  }
  return `${km.toFixed(1)} km`;
}

export interface MatchResult {
  score: number;
  sharedHobbies: string[];
  sameLifestyle: boolean;
}

/**
 * Calculates compatibility score (0-100) based on overlapping hobbies and lifestyle.
 */
export function calculateMatchScore(
  userHobbies: string[],
  userLifestyle: string,
  candidateHobbies: string[],
  candidateLifestyle: string
): MatchResult {
  const normalizedUser = new Set(userHobbies.map((h) => h.trim().toLowerCase()));
  const sharedHobbies = candidateHobbies.filter((h) =>
    normalizedUser.has(h.trim().toLowerCase())
  );
  const sameLifestyle =
    userLifestyle.trim().toLowerCase() !== '' &&
    userLifestyle.trim().toLowerCase() === candidateLifestyle.trim().toLowerCase();

  const unionSize = new Set([
    ...userHobbies.map((h) => h.trim().toLowerCase()),
    ...candidateHobbies.map((h) => h.trim().toLowerCase()),
  ]).size;

  const hobbyOverlapRatio = unionSize === 0 ? 0 : sharedHobbies.length / Math.min(Math.max(userHobbies.length, 1), Math.max(candidateHobbies.length, 1));
  const hobbyPoints = Math.min(72, Math.round(hobbyOverlapRatio * 72));
  const lifestylePoints = sameLifestyle ? 24 : 0;
  const basePoints = sharedHobbies.length > 0 || sameLifestyle ? 4 : 0;

  return {
    score: Math.min(100, hobbyPoints + lifestylePoints + basePoints),
    sharedHobbies,
    sameLifestyle,
  };
}

export interface NearbyFilterOptions {
  hobby: string;
  lifestyle: string;
  maxDistanceKm: number;
  onlyFriends: boolean;
  searchQuery: string;
  sortBy: 'match' | 'distance';
}

export interface EnrichedNearbyPerson extends NearbyPerson {
  distanceKm: number;
  distanceLabel: string;
  match: MatchResult;
}

export function filterAndSortPeople(
  people: NearbyPerson[],
  userCoords: Coordinates,
  userHobbies: string[],
  userLifestyle: string,
  filters: NearbyFilterOptions
): EnrichedNearbyPerson[] {
  const q = filters.searchQuery.trim().toLowerCase();

  const enriched: EnrichedNearbyPerson[] = people.map((person) => {
    const distanceKm = calculateDistanceKm(userCoords, {
      lat: person.lat,
      lng: person.lng,
    });
    const match = calculateMatchScore(
      userHobbies,
      userLifestyle,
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

  const filtered = enriched.filter((p) => {
    if (filters.onlyFriends && !p.isFriend) return false;
    if (p.distanceKm > filters.maxDistanceKm) return false;
    if (
      filters.hobby !== 'All' &&
      !p.hobbies.some((h) => h.toLowerCase() === filters.hobby.toLowerCase())
    ) {
      return false;
    }
    if (
      filters.lifestyle !== 'All' &&
      p.lifestyle.toLowerCase() !== filters.lifestyle.toLowerCase()
    ) {
      return false;
    }
    if (q) {
      const haystack = `${p.displayName} ${p.locationLabel} ${p.lifestyle} ${p.hobbies.join(' ')} ${p.statusNote}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (filters.sortBy === 'distance') {
      return a.distanceKm - b.distanceKm || b.match.score - a.match.score;
    }
    return b.match.score - a.match.score || a.distanceKm - b.distanceKm;
  });
}

export function buildChatId(uidA: string, uidB: string): string {
  const cleanA = uidA.replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanB = uidB.replace(/[^a-zA-Z0-9_-]/g, '');
  return [cleanA, cleanB].sort().join('__');
}

export interface MomentDraftInput {
  imageUrl: string;
  caption: string;
  locationTag: string;
  weatherTag: string;
  moodTag: string;
  stickersCount: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates Instant Pic payload synchronously with firebase-blueprint.json boundaries.
 */
export function validateMomentDraft(draft: MomentDraftInput): ValidationResult {
  const errors: string[] = [];
  if (!draft.imageUrl || draft.imageUrl.trim().length === 0) {
    errors.push('Select or capture a photo before sharing.');
  } else if (draft.imageUrl.length > 180000) {
    errors.push('Photo payload exceeds size limit; try a compressed snapshot.');
  }

  if (draft.caption.trim().length > 240) {
    errors.push('Caption must be 240 characters or fewer.');
  }
  if (!draft.locationTag.trim() || draft.locationTag.trim().length > 80) {
    errors.push('Add a location tag (1-80 characters).');
  }
  if (!draft.weatherTag.trim() || draft.weatherTag.trim().length > 40) {
    errors.push('Choose a weather tag.');
  }
  if (!draft.moodTag.trim() || draft.moodTag.trim().length > 40) {
    errors.push('Choose a mood tag.');
  }
  if (draft.stickersCount > 6) {
    errors.push('You can place up to 6 stickers on an instant pic.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
