import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChatId,
  calculateDistanceKm,
  calculateMatchScore,
  filterAndSortPeople,
  formatDistance,
  validateMomentDraft,
} from './matching';
import type { NearbyPerson } from '../types/roamline';

test('calculateDistanceKm computes realistic Haversine distances', () => {
  const doloresPark = { lat: 37.7596, lng: -122.4269 };
  const ferryBuilding = { lat: 37.7955, lng: -122.3937 };

  const samePoint = calculateDistanceKm(doloresPark, doloresPark);
  assert.equal(samePoint, 0);

  const dist = calculateDistanceKm(doloresPark, ferryBuilding);
  assert.ok(dist > 4.5 && dist < 5.5, `Expected ~4.95 km, got ${dist}`);
});

test('formatDistance displays meters below 1km and km above 1km', () => {
  assert.equal(formatDistance(0.35), '350 m');
  assert.equal(formatDistance(1.24), '1.2 km');
  assert.equal(formatDistance(0.01), '20 m');
});

test('calculateMatchScore awards points for shared hobbies and matching lifestyle', () => {
  const high = calculateMatchScore(
    ['Specialty Coffee', 'Trail Running', 'Analog Photography'],
    'Early Bird',
    ['Specialty Coffee', 'Trail Running', 'Bouldering'],
    'Early Bird'
  );
  assert.equal(high.sameLifestyle, true);
  assert.deepEqual(high.sharedHobbies, ['Specialty Coffee', 'Trail Running']);
  assert.ok(high.score >= 70, `Expected high score >= 70, got ${high.score}`);

  const zero = calculateMatchScore(
    ['Surf & Coastal'],
    'Night Owl',
    ['Board Games'],
    'Early Bird'
  );
  assert.equal(zero.score, 0);
  assert.equal(zero.sharedHobbies.length, 0);
});

test('filterAndSortPeople filters by hobby, lifestyle, and sorts by match or distance', () => {
  const samplePeople: NearbyPerson[] = [
    {
      id: 'p1',
      displayName: 'Maya',
      avatarUrl: '',
      initials: 'M',
      accentTone: '#2563EB',
      bio: '',
      lifestyle: 'Early Bird',
      hobbies: ['Specialty Coffee', 'Analog Photography'],
      lat: 37.761,
      lng: -122.425,
      locationLabel: 'Mission',
      weatherTag: 'Sunny 19°C',
      moodTag: 'Creative',
      statusNote: 'Shooting film',
      lastSeenLabel: '2m ago',
      isFriend: true,
      isLiveGps: true,
    },
    {
      id: 'p2',
      displayName: 'Kenji',
      avatarUrl: '',
      initials: 'K',
      accentTone: '#059669',
      bio: '',
      lifestyle: 'Night Owl',
      hobbies: ['Indie Vinyl'],
      lat: 37.7598,
      lng: -122.4268,
      locationLabel: 'Valencia St',
      weatherTag: 'Breezy 16°C',
      moodTag: 'Chill',
      statusNote: 'Digging crates',
      lastSeenLabel: '4m ago',
      isFriend: false,
      isLiveGps: true,
    },
  ];

  const byHobby = filterAndSortPeople(
    samplePeople,
    { lat: 37.7596, lng: -122.4269 },
    ['Specialty Coffee', 'Analog Photography'],
    'Early Bird',
    {
      hobby: 'Specialty Coffee',
      lifestyle: 'All',
      maxDistanceKm: 10,
      onlyFriends: false,
      searchQuery: '',
      sortBy: 'match',
    }
  );
  assert.equal(byHobby.length, 1);
  assert.equal(byHobby[0].id, 'p1');

  const byDistance = filterAndSortPeople(
    samplePeople,
    { lat: 37.7596, lng: -122.4269 },
    ['Specialty Coffee'],
    'Early Bird',
    {
      hobby: 'All',
      lifestyle: 'All',
      maxDistanceKm: 10,
      onlyFriends: false,
      searchQuery: '',
      sortBy: 'distance',
    }
  );
  assert.equal(byDistance[0].id, 'p2');
});

test('buildChatId produces deterministic order-independent IDs', () => {
  assert.equal(buildChatId('user_b', 'user_a'), 'user_a__user_b');
  assert.equal(buildChatId('user_a', 'user_b'), 'user_a__user_b');
});

test('validateMomentDraft enforces required fields and blueprint size caps', () => {
  const valid = validateMomentDraft({
    imageUrl: '/src/assets/images/test.jpg',
    caption: 'Morning pour-over in the sun',
    locationTag: 'Dolores Park, SF',
    weatherTag: 'Sunny 19°C',
    moodTag: 'Energized',
    stickersCount: 2,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.errors.length, 0);

  const invalid = validateMomentDraft({
    imageUrl: '',
    caption: 'x'.repeat(245),
    locationTag: '',
    weatherTag: '',
    moodTag: '',
    stickersCount: 7,
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.length >= 5);
});
