import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { MomentPost, NearbyPerson, UserProfile } from '../types/roamline';
import { PHOTO_FILTERS } from '../data/seedData';

function clampString(val: string, max: number): string {
  return val.trim().slice(0, max);
}

export async function syncUserProfileToFirestore(profile: UserProfile): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const uid = user.uid;
  const privateRef = doc(db, 'users', uid);
  const publicRef = doc(db, 'publicProfiles', uid);

  try {
    const existingPrivate = await getDoc(privateRef);
    if (!existingPrivate.exists()) {
      await setDoc(privateRef, {
        uid,
        email: clampString(user.email || 'user@example.com', 254),
        displayName: clampString(profile.displayName || user.displayName || 'Explorer', 60),
        gpsPrecision: profile.gpsPrecision,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privateRef, {
        displayName: clampString(profile.displayName || user.displayName || 'Explorer', 60),
        gpsPrecision: profile.gpsPrecision,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  try {
    const existingPublic = await getDoc(publicRef);
    const safeHobbies = (profile.hobbies.length > 0 ? profile.hobbies : ['Specialty Coffee'])
      .slice(0, 8)
      .map((h) => clampString(h, 40));

    if (!existingPublic.exists()) {
      await setDoc(publicRef, {
        uid,
        displayName: clampString(profile.displayName || user.displayName || 'Explorer', 60),
        avatarUrl: clampString(profile.avatarUrl || user.photoURL || '', 500),
        bio: clampString(profile.bio, 220),
        lifestyle: clampString(profile.lifestyle || 'Early Bird', 40),
        hobbies: safeHobbies,
        lat: profile.lat,
        lng: profile.lng,
        locationLabel: clampString(profile.locationLabel || 'Mission Dolores, SF', 80),
        weatherTag: clampString(profile.weatherTag || 'Sunny 19°C', 40),
        moodTag: clampString(profile.moodTag || 'Social', 40),
        sharingGps: profile.sharingGps,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(publicRef, {
        lat: profile.lat,
        lng: profile.lng,
        locationLabel: clampString(profile.locationLabel || 'Mission Dolores, SF', 80),
        weatherTag: clampString(profile.weatherTag || 'Sunny 19°C', 40),
        moodTag: clampString(profile.moodTag || 'Social', 40),
        sharingGps: profile.sharingGps,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publicProfiles/${uid}`);
  }
}

export async function updateProfilePreferencesInFirestore(profile: UserProfile): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  const publicRef = doc(db, 'publicProfiles', uid);
  try {
    const safeHobbies = (profile.hobbies.length > 0 ? profile.hobbies : ['Specialty Coffee'])
      .slice(0, 8)
      .map((h) => clampString(h, 40));
    await updateDoc(publicRef, {
      displayName: clampString(profile.displayName, 60),
      avatarUrl: clampString(profile.avatarUrl, 500),
      bio: clampString(profile.bio, 220),
      lifestyle: clampString(profile.lifestyle, 40),
      hobbies: safeHobbies,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicProfiles/${uid}`);
  }
}

export async function publishMomentToFirestore(moment: MomentPost): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const momentId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ref = doc(db, 'moments', momentId);
  try {
    const safeImage = moment.imageUrl.length <= 180000 ? moment.imageUrl : '';
    if (!safeImage) return;
    await setDoc(ref, {
      authorId: user.uid,
      authorName: clampString(moment.authorName || user.displayName || 'Explorer', 60),
      authorAvatar: clampString(moment.authorAvatar || user.photoURL || '', 500),
      imageUrl: safeImage,
      caption: clampString(moment.caption, 240),
      filterName: clampString(moment.filterName || 'Natural', 32),
      stickers: moment.stickers.slice(0, 6).map((s) => clampString(`${s.emoji} ${s.label}`, 40)),
      locationTag: clampString(moment.locationTag, 80),
      weatherTag: clampString(moment.weatherTag, 40),
      moodTag: clampString(moment.moodTag, 40),
      lat: moment.lat,
      lng: moment.lng,
      visibility: moment.visibility,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `moments/${momentId}`);
  }
}

export function subscribePublicMoments(
  onData: (moments: MomentPost[]) => void
): Unsubscribe {
  const uid = auth.currentUser?.uid;
  if (!uid) return () => {};
  const path = 'moments';
  const q = query(
    collection(db, path),
    where('visibility', '==', 'public'),
    orderBy('createdAt', 'desc'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: MomentPost[] = snap.docs.map((d) => {
        const data = d.data();
        const filterObj =
          PHOTO_FILTERS.find((f) => f.name === data.filterName) || PHOTO_FILTERS[0];
        const tsMs =
          typeof data.createdAt?.toMillis === 'function'
            ? data.createdAt.toMillis()
            : Date.now();
        return {
          id: d.id,
          authorId: data.authorId,
          authorName: data.authorName,
          authorAvatar: data.authorAvatar || '',
          imageUrl: data.imageUrl,
          caption: data.caption || '',
          filterName: data.filterName || 'Natural',
          filterCss: filterObj.cssFilter,
          stickers: Array.isArray(data.stickers)
            ? data.stickers.map((label: string, idx: number) => ({
                id: `${d.id}_st_${idx}`,
                stickerId: `st_${idx}`,
                label: label.replace(/^[^\w]+/, '').trim() || label,
                emoji: label.split(' ')[0] || '📍',
                x: 24 + ((idx * 26) % 52),
                y: 20 + ((idx * 18) % 50),
              }))
            : [],
          locationTag: data.locationTag,
          weatherTag: data.weatherTag,
          moodTag: data.moodTag,
          lat: data.lat,
          lng: data.lng,
          createdAtLabel: 'Synced live',
          createdAtMs: tsMs,
          likes: 1,
          visibility: data.visibility === 'friends' ? 'friends' : 'public',
        };
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeNearbyPublicProfiles(
  onData: (people: NearbyPerson[]) => void
): Unsubscribe {
  const uid = auth.currentUser?.uid;
  if (!uid) return () => {};
  const path = 'publicProfiles';
  const q = query(
    collection(db, path),
    where('sharingGps', '==', true),
    limit(25)
  );
  return onSnapshot(
    q,
    (snap) => {
      const others: NearbyPerson[] = snap.docs
        .filter((d) => d.id !== uid)
        .map((d) => {
          const data = d.data();
          const name = String(data.displayName || 'Roamline Member');
          const initials = name
            .split(' ')
            .map((p) => p[0])
            .join('')
            .slice(0, 2)
            .toUpperCase();
          return {
            id: d.id,
            displayName: name,
            avatarUrl: data.avatarUrl || '',
            initials: initials || 'RM',
            accentTone: '#2563EB',
            bio: data.bio || 'Exploring nearby spots on Roamline.',
            lifestyle: data.lifestyle || 'Weekend Explorer',
            hobbies: Array.isArray(data.hobbies) ? data.hobbies : ['Specialty Coffee'],
            lat: typeof data.lat === 'number' ? data.lat : 37.76,
            lng: typeof data.lng === 'number' ? data.lng : -122.42,
            locationLabel: data.locationLabel || 'Nearby',
            weatherTag: data.weatherTag || 'Sunny 19°C',
            moodTag: data.moodTag || 'Social',
            statusNote: data.bio || 'Live on the map right now.',
            lastSeenLabel: 'Live sync',
            isFriend: false,
            isLiveGps: true,
          };
        });
      onData(others);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
