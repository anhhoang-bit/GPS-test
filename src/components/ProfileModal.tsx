import { useEffect, useState } from 'react';
import { LogIn, LogOut, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { UserProfile } from '../types/roamline';
import { HOBBY_OPTIONS, LIFESTYLE_OPTIONS } from '../data/seedData';

interface ProfileModalProps {
  isOpen: boolean;
  userProfile: UserProfile;
  firebaseUser: User | null;
  onClose: () => void;
  onSaveProfile: (updated: UserProfile) => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
}

export function ProfileModal({
  isOpen,
  userProfile,
  firebaseUser,
  onClose,
  onSaveProfile,
  onSignInGoogle,
  onSignOutGoogle,
}: ProfileModalProps) {
  const [displayName, setDisplayName] = useState(userProfile.displayName);
  const [bio, setBio] = useState(userProfile.bio);
  const [lifestyle, setLifestyle] = useState(userProfile.lifestyle);
  const [hobbies, setHobbies] = useState<string[]>(userProfile.hobbies);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDisplayName(userProfile.displayName);
      setBio(userProfile.bio);
      setLifestyle(userProfile.lifestyle);
      setHobbies(userProfile.hobbies);
      setError(null);
    }
  }, [isOpen, userProfile]);

  if (!isOpen) return null;

  const toggleHobby = (hobby: string) => {
    setHobbies((prev) => {
      if (prev.includes(hobby)) {
        return prev.filter((h) => h !== hobby);
      }
      if (prev.length >= 8) return prev;
      return [...prev, hobby];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Display name is required.');
      return;
    }
    if (hobbies.length === 0) {
      setError('Select at least one hobby for nearby matching.');
      return;
    }

    onSaveProfile({
      ...userProfile,
      displayName: displayName.trim().slice(0, 60),
      bio: bio.trim().slice(0, 220),
      lifestyle,
      hobbies,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit Hobbies & Account"
      className="fixed inset-0 z-[1000] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl my-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Your Profile & Hobbies
          </h2>
          <button
            type="button"
            aria-label="Close profile settings"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Cloud Sync / Google Auth Row */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900">
                {firebaseUser ? 'Signed in to Roamline Cloud' : 'Sync Live Across Devices'}
              </p>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {firebaseUser
                  ? firebaseUser.email
                  : 'Sign in with Google to save your GPS check-ins and instant pics.'}
              </p>
            </div>
            {firebaseUser ? (
              <button
                type="button"
                onClick={onSignOutGoogle}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Google Sign In</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-800">Display Name</span>
              <input
                type="text"
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-800">Short Bio</span>
              <textarea
                rows={2}
                maxLength={220}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-800">Lifestyle Rhythm</span>
              <select
                value={lifestyle}
                onChange={(e) => setLifestyle(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900"
              >
                {LIFESTYLE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Hobbies & Interests (choose up to 8)
                </span>
                <span className="text-xs text-slate-400 tabular-nums">
                  {hobbies.length}/8
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {HOBBY_OPTIONS.map((hobby) => {
                  const active = hobbies.includes(hobby);
                  return (
                    <button
                      key={hobby}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleHobby(hobby)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        active
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {hobby}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs text-rose-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
            >
              Save Profile
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
