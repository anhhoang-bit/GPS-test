import { useState } from 'react';
import {
  Camera,
  CloudSun,
  Heart,
  MapPin,
  Smile,
  Sparkles,
} from 'lucide-react';
import type { MomentPost } from '../types/roamline';
import { MOOD_TAGS } from '../data/seedData';
import { Avatar } from './Avatar';

interface MomentsFeedViewProps {
  moments: MomentPost[];
  onOpenSnapModal: () => void;
  onToggleLike: (momentId: string) => void;
  onViewOnMap: (moment: MomentPost) => void;
}

export function MomentsFeedView({
  moments,
  onOpenSnapModal,
  onToggleLike,
  onViewOnMap,
}: MomentsFeedViewProps) {
  const [moodFilter, setMoodFilter] = useState<string>('All');

  const filteredMoments =
    moodFilter === 'All'
      ? moments
      : moments.filter((m) => m.moodTag.toLowerCase() === moodFilter.toLowerCase());

  return (
    <section
      aria-label="Instant Pics Moments Feed"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Instant Pics Around You
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Filtered snapshots pinned with live location, weather, and mood tags.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSnapModal}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap shrink-0 transition-colors"
        >
          <Camera className="w-4 h-4" />
          <span>Share Instant Pic</span>
        </button>
      </div>

      {/* Mood Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {['All', ...MOOD_TAGS].map((mood) => (
          <button
            key={mood}
            type="button"
            onClick={() => setMoodFilter(mood)}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              moodFilter === mood
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {mood}
          </button>
        ))}
      </div>

      {filteredMoments.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <p className="font-display text-base font-semibold text-slate-900">
            No instant pics with the {moodFilter} mood yet
          </p>
          <button
            type="button"
            onClick={onOpenSnapModal}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-medium hover:bg-blue-800"
          >
            Be the First to Share
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredMoments.map((moment) => (
            <article
              key={moment.id}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                {/* Author Header */}
                <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-slate-100">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      src={moment.authorAvatar}
                      name={moment.authorName}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {moment.authorName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {moment.createdAtLabel} · {moment.filterName}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onViewOnMap(moment)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium text-blue-700 hover:bg-blue-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Map Pin</span>
                  </button>
                </div>

                {/* Filtered Photo + Stickers */}
                <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                  <img
                    src={moment.imageUrl}
                    alt={moment.caption || moment.locationTag}
                    referrerPolicy="no-referrer"
                    style={{ filter: moment.filterCss }}
                    className="w-full h-full object-cover"
                  />
                  {moment.stickers.map((st) => (
                    <div
                      key={st.id}
                      style={{ left: `${st.x}%`, top: `${st.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 bg-slate-900/85 text-white text-xs font-medium px-2.5 py-1 rounded-lg shadow-sm whitespace-nowrap pointer-events-none"
                    >
                      {st.emoji} {st.label}
                    </div>
                  ))}
                </div>

                {/* Caption & Location/Weather/Mood Caption Bar */}
                <div className="p-4 space-y-3">
                  {moment.caption && (
                    <p className="text-sm text-slate-800 leading-relaxed">
                      {moment.caption}
                    </p>
                  )}

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                      <MapPin className="w-3.5 h-3.5 text-blue-700" />
                      {moment.locationTag}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <CloudSun className="w-3.5 h-3.5 text-slate-400" />
                      {moment.weatherTag}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Smile className="w-3.5 h-3.5 text-slate-400" />
                      {moment.moodTag}
                    </span>
                  </div>
                </div>
              </div>

              <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onToggleLike(moment.id)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    moment.likedByMe
                      ? 'bg-rose-50 text-rose-700'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${moment.likedByMe ? 'fill-current' : ''}`}
                  />
                  <span className="tabular-nums">{moment.likes} likes</span>
                </button>
                <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-slate-400" />
                  {moment.filterName}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
