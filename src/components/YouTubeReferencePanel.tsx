import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Link2,
  AlertCircle,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { DANCE_STYLE_PRESETS, extractYouTubeId } from '../data/presets';
import { DanceStylePreset } from '../types/motion';

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId: string;
          playerVars?: Record<string, number | string>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number }) => void;
            onError?: () => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy: () => void;
}

interface YouTubeReferencePanelProps {
  activePreset: DanceStylePreset;
  onSelectPreset: (preset: DanceStylePreset) => void;
  playbackRate: number;
  onPlaybackRateChange: (rate: number) => void;
  youtubeTimeSecRef: React.MutableRefObject<number>;
}

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1.0, 1.25];

function formatTimeSec(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60)
    .toString()
    .padStart(2, '0');
  const rem = (safe % 60).toFixed(1).padStart(4, '0');
  return `${mins}:${rem}`;
}

export const YouTubeReferencePanel: React.FC<YouTubeReferencePanelProps> = ({
  activePreset,
  onSelectPreset,
  playbackRate,
  onPlaybackRateChange,
  youtubeTimeSecRef,
}) => {
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);

  const [urlInput, setUrlInput] = useState('');
  const [customVideoId, setCustomVideoId] = useState<string | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [playerReady, setPlayerReady] = useState(false);
  const [playerError, setPlayerError] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  // VLC/MX Transport & A-B Loop state
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);

  const loopARef = useRef<number | null>(null);
  const loopBRef = useRef<number | null>(null);
  loopARef.current = loopA;
  loopBRef.current = loopB;

  const activeVideoId = customVideoId ?? activePreset.youtubeId;
  const isAbLoopActive = loopA !== null && loopB !== null && loopB > loopA;

  useEffect(() => {
    let mounted = true;
    const initPlayer = () => {
      if (!mounted || !playerContainerRef.current || !window.YT?.Player) return;
      if (playerRef.current) return;
      try {
        playerRef.current = new window.YT.Player(playerContainerRef.current, {
          videoId: activeVideoId,
          playerVars: {
            autoplay: 0,
            controls: 1,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
          },
          events: {
            onReady: (e) => {
              if (!mounted) return;
              setPlayerReady(true);
              setPlayerError(false);
              try {
                e.target.setPlaybackRate(playbackRate);
              } catch {
                // Ignore unsupported rate
              }
            },
            onStateChange: (e) => {
              if (!mounted) return;
              const YTState = window.YT?.PlayerState;
              if (YTState && e.data === YTState.PLAYING) {
                setIsPlaying(true);
              } else if (YTState && e.data === YTState.PAUSED) {
                setIsPlaying(false);
              } else if (YTState && e.data === YTState.ENDED) {
                setIsPlaying(false);
                if (loopARef.current !== null && playerRef.current) {
                  playerRef.current.seekTo(loopARef.current, true);
                  playerRef.current.playVideo();
                }
              }
            },
            onError: () => {
              if (!mounted) return;
              setPlayerError(true);
            },
          },
        });
      } catch {
        setPlayerError(true);
      }
    };

    if (window.YT && window.YT.Player) {
      initPlayer();
    } else {
      const existingScript = document.querySelector(
        'script[src="https://www.youtube.com/iframe_api"]'
      );
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prevCallback) prevCallback();
        initPlayer();
      };
      if (!existingScript) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        tag.onerror = () => {
          if (mounted) setPlayerError(true);
        };
        document.head.appendChild(tag);
      }
    }

    return () => {
      mounted = false;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // Ignore cleanup errors
        }
        playerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll YouTube playhead for timeline scrubber, youtube_sync_sec, and A-B beat loop
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!playerReady || !playerRef.current) return;
      try {
        const cur = playerRef.current.getCurrentTime?.() ?? 0;
        const dur = playerRef.current.getDuration?.() ?? 0;
        youtubeTimeSecRef.current = Number(cur.toFixed(3));
        setCurrentTimeSec(cur);
        if (dur > 0) setDurationSec(dur);

        const a = loopARef.current;
        const b = loopBRef.current;
        if (a !== null && b !== null && b > a && cur >= b) {
          playerRef.current.seekTo(a, true);
        }
      } catch {
        // Ignore transient YouTube API query errors
      }
    }, 80);

    return () => window.clearInterval(timer);
  }, [playerReady, youtubeTimeSecRef]);

  useEffect(() => {
    if (playerReady && playerRef.current) {
      try {
        playerRef.current.loadVideoById(activeVideoId, activePreset.cueTimeSec);
        playerRef.current.pauseVideo();
        setIsPlaying(false);
        setPlayerError(false);
        setLoopA(null);
        setLoopB(null);
      } catch {
        // Ignore transient player load errors
      }
    }
  }, [activeVideoId, activePreset.cueTimeSec, playerReady]);

  useEffect(() => {
    if (playerReady && playerRef.current) {
      try {
        playerRef.current.setPlaybackRate(playbackRate);
      } catch {
        // Ignore if rate is unsupported
      }
    }
  }, [playbackRate, playerReady]);

  const handleLoadCustomUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractYouTubeId(urlInput);
    if (!id) {
      setUrlError('Enter a valid YouTube link or 11-character video ID.');
      return;
    }
    setUrlError(null);
    setCustomVideoId(id);
  };

  const handleTogglePlay = () => {
    if (!playerRef.current || !playerReady) return;
    if (isPlaying) {
      playerRef.current.pauseVideo();
    } else {
      playerRef.current.playVideo();
    }
  };

  const handleStepFrame = (deltaSec: number) => {
    if (!playerRef.current || !playerReady) return;
    playerRef.current.pauseVideo();
    setIsPlaying(false);
    const next = Math.max(0, currentTimeSec + deltaSec);
    playerRef.current.seekTo(next, true);
    setCurrentTimeSec(next);
    youtubeTimeSecRef.current = Number(next.toFixed(3));
  };

  const handleRestartCue = () => {
    if (!playerRef.current || !playerReady) return;
    const target = loopA ?? activePreset.cueTimeSec;
    playerRef.current.seekTo(target, true);
    playerRef.current.playVideo();
  };

  return (
    <section className="flex flex-col bg-[#11161F] border border-white/[0.08] rounded-xl overflow-hidden min-h-[480px]">
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.08]">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">01. YouTube Reference Lab</h2>
          <p className="text-xs text-slate-400">
            {activePreset.shortLabel} ·{' '}
            {isAbLoopActive
              ? `A–B Loop ${loopA!.toFixed(1)}s–${loopB!.toFixed(1)}s`
              : loopA !== null
                ? `Point A: ${loopA.toFixed(1)}s`
                : 'A–B Loop Off'}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleStepFrame(-0.04)}
            disabled={!playerReady || playerError}
            title="Step -1 frame (-40ms)"
            className="p-1.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 disabled:opacity-40 transition-colors"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleTogglePlay}
            disabled={!playerReady || playerError}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-slate-100 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => handleStepFrame(0.04)}
            disabled={!playerReady || playerError}
            title="Step +1 frame (+40ms)"
            className="p-1.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 disabled:opacity-40 transition-colors"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRestartCue}
            disabled={!playerReady || playerError}
            title="Restart from cue / Point A"
            className="p-1.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 disabled:opacity-40 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Style Preset Selector */}
      <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#0E131B]">
        <div className="flex flex-wrap gap-1.5">
          {DANCE_STYLE_PRESETS.map((preset) => {
            const isSelected = preset.id === activePreset.id && !customVideoId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setCustomVideoId(null);
                  setUrlError(null);
                  onSelectPreset(preset);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.1] hover:text-white'
                }`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom YouTube URL Input */}
      <form
        onSubmit={handleLoadCustomUrl}
        className="px-4 py-2.5 border-b border-white/[0.08] flex items-center gap-2"
      >
        <div className="relative flex-1">
          <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (urlError) setUrlError(null);
            }}
            placeholder="Paste YouTube URL or 11-char ID..."
            className="w-full bg-[#0A0D12] border border-white/[0.1] rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>
        <button
          type="submit"
          className="px-3 py-1.5 text-xs font-medium rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-slate-100 transition-colors whitespace-nowrap shrink-0"
        >
          Load Video
        </button>
      </form>
      {urlError && (
        <div className="px-4 py-1.5 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-300 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{urlError}</span>
        </div>
      )}

      {/* Video Player Viewport */}
      <div className="relative flex-1 bg-black min-h-[200px]">
        <div ref={playerContainerRef} className="w-full h-full min-h-[200px]" />
        {playerError && (
          <div className="absolute inset-0 bg-[#0A0D12] flex flex-col items-center justify-center p-6 text-center">
            <AlertCircle className="w-6 h-6 text-amber-400 mb-2" />
            <p className="text-sm font-medium text-slate-200 mb-1">YouTube Embed Unavailable</p>
            <p className="text-xs text-slate-400 max-w-xs mb-3">
              The embedded video cannot play in this sandboxed browser or offline network. Reference biomechanics and target angles remain active.
            </p>
            <button
              type="button"
              onClick={() => {
                setPlayerError(false);
                if (playerRef.current) {
                  try {
                    playerRef.current.loadVideoById(activeVideoId, 0);
                  } catch {
                    setPlayerError(true);
                  }
                }
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-slate-200 transition-colors"
            >
              Retry Embed
            </button>
          </div>
        )}
      </div>

      {/* VLC / MX Transport Scrubber + A-B Loop + Speeds */}
      <div className="px-4 py-3 border-t border-white/[0.08] bg-[#0E131B] flex flex-col gap-2.5">
        {/* Timeline Scrubber */}
        <div className="flex items-center gap-2.5 text-xs font-mono tabular-nums text-slate-400">
          <span>{formatTimeSec(currentTimeSec)}</span>
          <input
            type="range"
            min={0}
            max={durationSec > 0 ? durationSec : 100}
            step={0.1}
            value={currentTimeSec}
            disabled={!playerReady || playerError || durationSec <= 0}
            onChange={(e) => {
              const next = Number(e.target.value);
              setCurrentTimeSec(next);
              youtubeTimeSecRef.current = Number(next.toFixed(3));
              if (playerRef.current && playerReady) {
                playerRef.current.seekTo(next, true);
              }
            }}
            className="flex-1 accent-cyan-400 disabled:opacity-40"
          />
          <span>{formatTimeSec(durationSec)}</span>
        </div>

        {/* Speed & A-B Beat Loop Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-[#0A0D12] p-0.5 rounded-md border border-white/[0.08]">
            {SPEED_OPTIONS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => onPlaybackRateChange(rate)}
                className={`px-2 py-1 text-[11px] font-mono rounded transition-colors whitespace-nowrap shrink-0 ${
                  playbackRate === rate
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!playerReady || playerError}
              onClick={() => {
                setLoopA(currentTimeSec);
                setLoopB(null);
              }}
              className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                loopA !== null
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-white/[0.05] border-white/[0.08] text-slate-300 hover:text-white disabled:opacity-40'
              }`}
            >
              Set A
            </button>
            <button
              type="button"
              disabled={!playerReady || playerError || loopA === null || currentTimeSec <= loopA}
              onClick={() => {
                if (loopA !== null && currentTimeSec > loopA && playerRef.current) {
                  setLoopB(currentTimeSec);
                  playerRef.current.seekTo(loopA, true);
                  playerRef.current.playVideo();
                }
              }}
              className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                isAbLoopActive
                  ? 'bg-amber-500 text-slate-950 border-amber-500 font-semibold'
                  : 'bg-white/[0.05] border-white/[0.08] text-slate-300 hover:text-white disabled:opacity-40'
              }`}
            >
              Set B
            </button>
            {(loopA !== null || loopB !== null) && (
              <button
                type="button"
                onClick={() => {
                  setLoopA(null);
                  setLoopB(null);
                }}
                className="px-2 py-1 text-[11px] font-medium rounded bg-white/[0.05] hover:bg-white/[0.1] text-slate-400 hover:text-white whitespace-nowrap"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
