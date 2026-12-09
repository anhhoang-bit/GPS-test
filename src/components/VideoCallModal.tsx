import { useEffect, useRef, useState } from 'react';
import {
  MapPin,
  Mic,
  MicOff,
  PhoneOff,
  Video,
  VideoOff,
} from 'lucide-react';
import type { EnrichedNearbyPerson } from '../utils/matching';
import { Avatar } from './Avatar';

interface VideoCallModalProps {
  person: EnrichedNearbyPerson | null;
  userLocationLabel: string;
  onClose: () => void;
  onShareGpsInCall: (personId: string) => void;
}

export function VideoCallModal({
  person,
  userLocationLabel,
  onClose,
  onShareGpsInCall,
}: VideoCallModalProps) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [sharedPinNotice, setSharedPinNotice] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!person) return;
    setElapsedSec(0);
    setMicMuted(false);
    setCameraOff(false);
    setSharedPinNotice(false);

    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);

    let cancelled = false;
    if (navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: true })
        .then((stream) => {
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          setCameraActive(true);
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
        })
        .catch(() => {
          setCameraActive(false);
        });
    }

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [person?.id]);

  useEffect(() => {
    if (!streamRef.current) return;
    streamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !micMuted;
    });
  }, [micMuted]);

  useEffect(() => {
    if (!streamRef.current) return;
    streamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = !cameraOff;
    });
  }, [cameraOff]);

  if (!person) return null;

  const minutes = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const seconds = String(elapsedSec % 60).padStart(2, '0');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Video call with ${person.displayName}`}
      className="fixed inset-0 z-[1100] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-3xl w-full overflow-hidden shadow-2xl text-white">
        {/* Remote Video Stage */}
        <div className="relative aspect-[16/10] bg-slate-950 overflow-hidden">
          {person.avatarUrl ? (
            <img
              src={person.avatarUrl}
              alt={person.displayName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-90"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-slate-800">
              <Avatar
                name={person.displayName}
                initials={person.initials}
                accentTone={person.accentTone}
                size="xl"
              />
            </div>
          )}

          {/* Top Scrim Bar */}
          <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/75 to-transparent p-5 flex items-start justify-between">
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight">
                {person.displayName}
              </h2>
              <p className="text-xs text-slate-200 mt-0.5">
                {person.locationLabel} · {person.distanceLabel} away · {person.moodTag}
              </p>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-black/50 backdrop-blur-sm text-xs font-mono tabular-nums text-emerald-300">
              Connected · {minutes}:{seconds}
            </div>
          </div>

          {/* Local Camera Picture-in-Picture */}
          <div className="absolute bottom-4 right-4 w-36 sm:w-44 aspect-[4/3] rounded-2xl overflow-hidden border-2 border-white/20 bg-slate-800 shadow-xl flex items-center justify-center">
            {cameraActive && !cameraOff ? (
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover scale-x-[-1]"
              />
            ) : (
              <div className="text-center px-2">
                <p className="text-xs font-medium text-slate-200">
                  {cameraOff ? 'Camera Off' : 'You (Preview)'}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {userLocationLabel}
                </p>
              </div>
            )}
          </div>

          {sharedPinNotice && (
            <div className="absolute bottom-4 left-4 bg-emerald-700/95 text-white text-xs font-medium px-3.5 py-2 rounded-xl shadow-lg">
              Live GPS pin sent to {person.displayName}
            </div>
          )}
        </div>

        {/* Call Controls */}
        <div className="px-6 py-4 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onShareGpsInCall(person.id);
              setSharedPinNotice(true);
              window.setTimeout(() => setSharedPinNotice(false), 3000);
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 inline-flex items-center gap-2 transition-colors"
          >
            <MapPin className="w-4 h-4 text-blue-400" />
            <span>Drop GPS Pin</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
              aria-pressed={micMuted}
              onClick={() => setMicMuted((m) => !m)}
              className={`min-h-[48px] min-w-[48px] rounded-full inline-flex items-center justify-center transition-colors ${
                micMuted
                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                  : 'bg-slate-800 text-white hover:bg-slate-700'
              }`}
            >
              {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <button
              type="button"
              aria-label={cameraOff ? 'Turn camera on' : 'Turn camera off'}
              aria-pressed={cameraOff}
              onClick={() => setCameraOff((c) => !c)}
              className={`min-h-[48px] min-w-[48px] rounded-full inline-flex items-center justify-center transition-colors ${
                cameraOff
                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                  : 'bg-slate-800 text-white hover:bg-slate-700'
              }`}
            >
              {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>

            <button
              type="button"
              aria-label="End video call"
              onClick={onClose}
              className="min-h-[48px] px-5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <PhoneOff className="w-4 h-4" />
              <span>End Call</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
