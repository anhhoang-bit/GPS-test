import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CloudSun,
  Loader2,
  MapPin,
  Smile,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { MomentPost, StickerPlacement, UserProfile } from '../types/roamline';
import {
  INSTANT_PIC_SAMPLE_BACKDROPS,
  MOOD_TAGS,
  PHOTO_FILTERS,
  QUICK_CAPTIONS,
  STICKER_PRESETS,
  WEATHER_TAGS,
} from '../data/seedData';
import { validateMomentDraft } from '../utils/matching';

interface InstantPicModalProps {
  isOpen: boolean;
  userProfile: UserProfile;
  onClose: () => void;
  onPublish: (moment: MomentPost) => void;
}

export function InstantPicModal({
  isOpen,
  userProfile,
  onClose,
  onPublish,
}: InstantPicModalProps) {
  const [sourceMode, setSourceMode] = useState<'presets' | 'camera' | 'upload'>('presets');
  const [imageUrl, setImageUrl] = useState<string>(INSTANT_PIC_SAMPLE_BACKDROPS[0].url);
  const [selectedFilterId, setSelectedFilterId] = useState<string>('sunlit');
  const [stickers, setStickers] = useState<StickerPlacement[]>([]);
  const [caption, setCaption] = useState<string>('');
  const [locationTag, setLocationTag] = useState<string>(userProfile.locationLabel);
  const [weatherTag, setWeatherTag] = useState<string>(userProfile.weatherTag);
  const [moodTag, setMoodTag] = useState<string>(userProfile.moodTag);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isSuggestingCaption, setIsSuggestingCaption] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const [draggingStickerId, setDraggingStickerId] = useState<string | null>(null);

  const activeFilter =
    PHOTO_FILTERS.find((f) => f.id === selectedFilterId) || PHOTO_FILTERS[0];

  useEffect(() => {
    setLocationTag(userProfile.locationLabel);
    setWeatherTag(userProfile.weatherTag);
    setMoodTag(userProfile.moodTag);
  }, [userProfile.locationLabel, userProfile.weatherTag, userProfile.moodTag, isOpen]);

  useEffect(() => {
    if (!isOpen || sourceMode !== 'camera') {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    setCameraError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera is unavailable in this browser. Pick a scene or upload a photo.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError('Camera access was blocked or no webcam was found. Choose a preset or upload a photo.');
        }
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen, sourceMode]);

  if (!isOpen) return null;

  const handleCaptureCameraFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    const targetW = 640;
    const targetH = Math.round((video.videoHeight / video.videoWidth) * targetW) || 480;
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, targetW, targetH);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    setImageUrl(dataUrl);
    setSourceMode('presets');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 640;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setImageUrl(canvas.toDataURL('image/jpeg', 0.7));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleAddSticker = (preset: (typeof STICKER_PRESETS)[number]) => {
    if (stickers.length >= 6) return;
    const positions = [
      { x: 24, y: 20 },
      { x: 76, y: 22 },
      { x: 26, y: 78 },
      { x: 75, y: 76 },
      { x: 50, y: 24 },
      { x: 50, y: 74 },
    ];
    const pos = positions[stickers.length % positions.length];
    setStickers((prev) => [
      ...prev,
      {
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        stickerId: preset.id,
        label: preset.label,
        emoji: preset.emoji,
        x: pos.x,
        y: pos.y,
      },
    ]);
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingStickerId || !previewRef.current) return;
    const rect = previewRef.current.getBoundingClientRect();
    const x = Math.max(10, Math.min(90, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(10, Math.min(90, ((e.clientY - rect.top) / rect.height) * 100));
    setStickers((prev) =>
      prev.map((s) => (s.id === draggingStickerId ? { ...s, x, y } : s))
    );
  };

  const handleSuggestCaption = async () => {
    if (isSuggestingCaption) return;
    setIsSuggestingCaption(true);
    try {
      const response = await fetch('/api/gemini/quick-caption', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationTag,
          weatherTag,
          moodTag,
          filterName: activeFilter.name,
        }),
      });
      const data = await response.json();
      if (response.ok && data.caption) {
        setCaption(data.caption);
      }
    } catch {
      // Keep user's existing draft untouched on error
    } finally {
      setIsSuggestingCaption(false);
    }
  };

  const handlePublishClick = () => {
    const check = validateMomentDraft({
      imageUrl,
      caption,
      locationTag,
      weatherTag,
      moodTag,
      stickersCount: stickers.length,
    });

    if (!check.valid) {
      setValidationErrors(check.errors);
      return;
    }

    setValidationErrors([]);

    const newMoment: MomentPost = {
      id: `moment_${Date.now()}`,
      authorId: userProfile.uid,
      authorName: userProfile.displayName,
      authorAvatar: userProfile.avatarUrl,
      imageUrl,
      caption: caption.trim() || `Checked in at ${locationTag.trim()}`,
      filterName: activeFilter.name,
      filterCss: activeFilter.cssFilter,
      stickers,
      locationTag: locationTag.trim(),
      weatherTag: weatherTag.trim(),
      moodTag: moodTag.trim(),
      lat: userProfile.lat,
      lng: userProfile.lng,
      createdAtLabel: 'Just now',
      createdAtMs: Date.now(),
      likes: 1,
      likedByMe: true,
      visibility: 'public',
    };

    onPublish(newMoment);
    setCaption('');
    setStickers([]);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Instant Pic Studio"
      className="fixed inset-0 z-[1000] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-3xl max-w-4xl w-full overflow-hidden shadow-2xl my-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Instant Pic Studio
            </h2>
            <p className="text-xs text-slate-500">
              Add filters, draggable stickers, quick captions, and live map tags.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Instant Pic Studio"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Live Photo Canvas Preview (7 cols) */}
          <div className="lg:col-span-7 p-5 bg-slate-50 border-b lg:border-b-0 lg:border-r border-slate-200 space-y-4">
            {/* Source Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex p-1 bg-slate-200/70 rounded-xl">
                <button
                  type="button"
                  onClick={() => setSourceMode('presets')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    sourceMode === 'presets'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Scenes
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('camera')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg inline-flex items-center gap-1 transition-colors ${
                    sourceMode === 'camera'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Camera</span>
                </button>
                <label className="px-3 py-1.5 text-xs font-medium rounded-lg inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              <span className="text-xs text-slate-500">
                Filter: <strong className="text-slate-800">{activeFilter.name}</strong>
              </span>
            </div>

            {/* Canvas Stage */}
            <div
              ref={previewRef}
              onPointerMove={handlePreviewPointerMove}
              onPointerUp={() => setDraggingStickerId(null)}
              onPointerLeave={() => setDraggingStickerId(null)}
              className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-900 select-none border border-slate-200"
            >
              {sourceMode === 'camera' ? (
                <div className="w-full h-full relative flex items-center justify-center bg-slate-900">
                  {cameraError ? (
                    <p className="text-xs text-slate-200 px-6 text-center">{cameraError}</p>
                  ) : (
                    <>
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        style={{ filter: activeFilter.cssFilter }}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={handleCaptureCameraFrame}
                        className="absolute bottom-4 left-1/2 -translate-x-1/2 px-5 py-2.5 rounded-full bg-white text-slate-900 text-xs font-bold shadow-lg hover:bg-slate-100"
                      >
                        Capture Frame
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <>
                  <img
                    src={imageUrl}
                    alt="Instant Pic Preview"
                    referrerPolicy="no-referrer"
                    style={{ filter: activeFilter.cssFilter }}
                    className="w-full h-full object-cover"
                  />
                  {stickers.map((st) => (
                    <div
                      key={st.id}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        setDraggingStickerId(st.id);
                      }}
                      style={{ left: `${st.x}%`, top: `${st.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 bg-slate-900/90 text-white text-xs font-medium px-2.5 py-1.5 rounded-lg shadow-md inline-flex items-center gap-1.5 cursor-grab active:cursor-grabbing whitespace-nowrap"
                    >
                      <span>
                        {st.emoji} {st.label}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${st.label} sticker`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setStickers((prev) => prev.filter((item) => item.id !== st.id));
                        }}
                        className="text-slate-300 hover:text-white ml-0.5"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </>
              )}

              {/* Live Caption Bar Preview overlay */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-4 py-3 text-white pointer-events-none">
                {caption && (
                  <p className="text-sm font-medium leading-snug line-clamp-2 mb-1">
                    {caption}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-200">
                  <span>{locationTag || 'Location'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{weatherTag}</span>
                  <span aria-hidden="true">·</span>
                  <span>{moodTag}</span>
                </div>
              </div>
            </div>

            {/* Scene Preset Picker */}
            {sourceMode === 'presets' && (
              <div className="grid grid-cols-4 gap-2">
                {INSTANT_PIC_SAMPLE_BACKDROPS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setImageUrl(item.url)}
                    className={`rounded-xl overflow-hidden border-2 transition-colors text-left ${
                      imageUrl === item.url
                        ? 'border-blue-700'
                        : 'border-transparent hover:border-slate-300'
                    }`}
                  >
                    <img
                      src={item.url}
                      alt={item.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-12 object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Caption Bar: Location, Weather & Mood Tags right below the photo */}
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">
                  Caption Bar Tags (Pinned to Map)
                </h3>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {userProfile.lat.toFixed(3)}, {userProfile.lng.toFixed(3)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-blue-700" />
                    Location
                  </span>
                  <input
                    type="text"
                    aria-label="Location Tag"
                    maxLength={80}
                    value={locationTag}
                    onChange={(e) => setLocationTag(e.target.value)}
                    className="w-full min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 inline-flex items-center gap-1">
                    <CloudSun className="w-3 h-3 text-slate-500" />
                    Weather
                  </span>
                  <select
                    aria-label="Weather Tag"
                    value={weatherTag}
                    onChange={(e) => setWeatherTag(e.target.value)}
                    className="w-full min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-900"
                  >
                    {WEATHER_TAGS.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 inline-flex items-center gap-1">
                    <Smile className="w-3 h-3 text-slate-500" />
                    Mood
                  </span>
                  <select
                    aria-label="Mood Tag"
                    value={moodTag}
                    onChange={(e) => setMoodTag(e.target.value)}
                    className="w-full min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-900"
                  >
                    {MOOD_TAGS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </div>

          {/* Right: Filters, Stickers, Quick Caption & Pinned Submit (5 cols) */}
          <div className="lg:col-span-5 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {/* 1. Filters */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-900">Filters</h3>
                <div className="grid grid-cols-3 gap-1.5">
                  {PHOTO_FILTERS.map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => setSelectedFilterId(filter.id)}
                      className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        selectedFilterId === filter.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {filter.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Stickers */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Stickers (drag on photo)
                  </h3>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {stickers.length}/6
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {STICKER_PRESETS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      disabled={stickers.length >= 6}
                      onClick={() => handleAddSticker(st)}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-medium text-slate-800 text-left truncate transition-colors"
                    >
                      {st.emoji} {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Quick Caption Option */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="instant-pic-caption"
                    className="text-xs font-semibold text-slate-900"
                  >
                    Quick Caption
                  </label>
                  <button
                    type="button"
                    disabled={isSuggestingCaption}
                    onClick={handleSuggestCaption}
                    className="text-xs font-medium text-blue-700 hover:text-blue-800 inline-flex items-center gap-1"
                  >
                    {isSuggestingCaption ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>Suggest</span>
                  </button>
                </div>

                <textarea
                  id="instant-pic-caption"
                  rows={2}
                  maxLength={240}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Write a quick note or tap a preset below..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
                />

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_CAPTIONS.slice(0, 4).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCaption(preset)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-medium text-slate-700 text-left transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {validationErrors.length > 0 && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1"
                >
                  {validationErrors.map((err) => (
                    <p key={err}>{err}</p>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePublishClick}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
              >
                Share Instant Pic
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
