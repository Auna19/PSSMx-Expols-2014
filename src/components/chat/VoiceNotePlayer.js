'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2 } from 'lucide-react';

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function VoiceNotePlayer({ src, variant = 'other', fallbackDuration = 0 }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(fallbackDuration || 0);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setErrorMsg('');
    if (fallbackDuration) setDuration(fallbackDuration);
  }, [src, fallbackDuration]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !src) return;
    setErrorMsg('');

    try {
      if (playing) {
        audio.pause();
        setPlaying(false);
      } else {
        if (audio.ended) audio.currentTime = 0;
        await audio.play();
        setPlaying(true);
      }
    } catch {
      setPlaying(false);
      setErrorMsg('Unable to play audio');
    }
  };

  const handleSeek = (e) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(duration) || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    audio.currentTime = pct * duration;
    setCurrentTime(audio.currentTime);
  };

  const progress =
    Number.isFinite(duration) && duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const isMe = variant === 'me';

  return (
    <div
      className={`flex min-w-[210px] max-w-full items-center gap-2.5 rounded-xl px-2.5 py-2 ${
        isMe ? 'bg-navy-800 text-white' : 'bg-slate-100 text-navy-900'
      }`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="auto"
        playsInline
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
      />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-xs transition-transform active:scale-95 ${
          isMe
            ? 'bg-gold-500 text-navy-950 hover:bg-gold-400'
            : 'bg-navy-900 text-white hover:bg-navy-800'
        }`}
      >
        {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
      </button>

      <div className="min-w-0 flex-1">
        <div
          onClick={handleSeek}
          role="slider"
          aria-label="Audio progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration || 0)}
          aria-valuenow={Math.round(currentTime || 0)}
          tabIndex={0}
          className={`h-2 w-full cursor-pointer overflow-hidden rounded-full ${
            isMe ? 'bg-white/20' : 'bg-slate-300'
          }`}
        >
          <div
            style={{ width: `${playing && progress === 0 ? 15 : progress}%` }}
            className={`h-full rounded-full transition-all ${
              isMe ? 'bg-gold-400' : 'bg-navy-900'
            }`}
          />
        </div>
        <div className="mt-1 flex items-center justify-between text-[10px] opacity-80">
          <span className="inline-flex items-center gap-1">
            <Volume2 className="h-3 w-3" />
            <span>{errorMsg || (playing ? fmtTime(currentTime) : fmtTime(duration || currentTime))}</span>
          </span>
          <span>Voice Note</span>
        </div>
      </div>
    </div>
  );
}
