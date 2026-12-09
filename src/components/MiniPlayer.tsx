import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence, useDragControls, useMotionValue, animate } from 'motion/react';
import {
  Maximize2,
  X,
  Play,
  Pause,
  Move,
  SkipForward,
  SkipBack,
  Volume2,
  VolumeX,
  Minus,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Tv,
  Maximize,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import YouTube, { YouTubePlayer } from 'react-youtube';

type SnapCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export function MiniPlayer() {
  const {
    miniPlayerActive,
    setMiniPlayerActive,
    miniPlayerUrl,
    miniPlayerTitle,
    qualityMode,
  } = useAppStore();
  const isLowQuality = qualityMode === 'low';
  const navigate = useNavigate();

  const [size, setSize] = useState<'mini' | 'medium' | 'expanded'>('mini');
  const [corner, setCorner] = useState<SnapCorner>('bottom-right');
  const [snapTick, setSnapTick] = useState(0);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const [isTucked, setIsTucked] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [isHovered, setIsHovered] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const initialTimerRef = useRef<number | null>(null);
  const dragControls = useDragControls();
  const mvX = useMotionValue(Math.max(16, (typeof window !== 'undefined' ? window.innerWidth : 1280) - 424));
  const mvY = useMotionValue(Math.max(16, (typeof window !== 'undefined' ? window.innerHeight : 720) - 249));

  // Reset state & briefly preview controls when miniplayer opens or URL changes
  useEffect(() => {
    setIsPlaying(true);
    setIsTucked(false);
    setReloadKey(0);
    if (!miniPlayerActive) return;

    setIsHovered(true);
    if (initialTimerRef.current) window.clearTimeout(initialTimerRef.current);
    initialTimerRef.current = window.setTimeout(() => {
      // Only auto-hide if cursor is not currently inside the miniplayer bounds
      const el = containerRef.current;
      if (el && el.matches(':hover')) return;
      setIsHovered(false);
    }, 2400);

    return () => {
      if (initialTimerRef.current) window.clearTimeout(initialTimerRef.current);
    };
  }, [miniPlayerActive, miniPlayerUrl]);

  // Keep hover accurate even when pointer crosses into a cross-origin movie iframe
  useEffect(() => {
    if (!miniPlayerActive || isTucked) return;

    const handleGlobalMove = (e: PointerEvent | MouseEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      if (!inside) {
        setIsHovered(false);
      } else {
        setIsHovered(true);
      }
    };

    window.addEventListener('pointermove', handleGlobalMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handleGlobalMove);
    };
  }, [miniPlayerActive, isTucked]);

  const handlePointerLeave = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const stillInsideIframe =
        e.clientX > rect.left + 2 &&
        e.clientX < rect.right - 2 &&
        e.clientY > rect.top + 2 &&
        e.clientY < rect.bottom - 2;
      if (stillInsideIframe) {
        // Pointer entered the cross-origin movie iframe — keep controls visible
        setIsHovered(true);
        return;
      }
    }
    setIsHovered(false);
  }, []);

  // Track viewport size cleanly so corner-snap coordinates remain in bounds
  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const currentDims = (() => {
    if (isTucked) return { width: 60, height: 120 };
    switch (size) {
      case 'expanded':
        return { width: Math.min(640, Math.max(280, viewport.w - 32)), height: Math.min(360, Math.max(160, viewport.h - 48)) };
      case 'medium':
        return { width: Math.min(520, Math.max(260, viewport.w - 32)), height: Math.min(292, Math.max(150, viewport.h - 48)) };
      default:
        return { width: Math.min(400, Math.max(240, viewport.w - 32)), height: Math.min(225, Math.max(140, viewport.h - 48)) };
    }
  })();

  const getCornerTarget = useCallback(
    (c: SnapCorner, d: { width: number; height: number }, vp: { w: number; h: number }, tucked: boolean) => {
      const margin = 24;
      const isRight = c.endsWith('right');
      const isBottom = c.startsWith('bottom');
      const maxX = Math.max(12, vp.w - d.width - margin);
      const maxY = Math.max(12, vp.h - d.height - margin);
      const baseX = isRight ? maxX : margin;
      const baseY = isBottom ? maxY : margin;
      if (tucked) {
        return {
          x: isRight ? vp.w - d.width + 18 : -18,
          y: baseY,
        };
      }
      return { x: baseX, y: baseY };
    },
    []
  );

  // Spring-snap to the active corner when opening, resizing, tucking, resizing window, or ending drag
  useEffect(() => {
    if (!miniPlayerActive) return;
    const target = getCornerTarget(corner, currentDims, viewport, isTucked);
    const transition = isLowQuality
      ? { duration: 0 }
      : { type: 'spring' as const, stiffness: 320, damping: 28, mass: 0.9 };
    const cx = animate(mvX, target.x, transition);
    const cy = animate(mvY, target.y, transition);
    return () => {
      cx.stop();
      cy.stop();
    };
  }, [miniPlayerActive, corner, currentDims.width, currentDims.height, viewport.w, viewport.h, isTucked, snapTick, isLowQuality, getCornerTarget, mvX, mvY]);

  const handleDragEnd = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const isRight = centerX >= viewport.w / 2;
    const isBottom = centerY >= viewport.h / 2;
    const nextCorner: SnapCorner = `${isBottom ? 'bottom' : 'top'}-${isRight ? 'right' : 'left'}`;
    setCorner(nextCorner);
    setSnapTick((t) => t + 1);
  }, [viewport.w, viewport.h]);

  if (!miniPlayerActive) return null;

  const isYoutube = miniPlayerUrl.includes('youtube.com') || miniPlayerUrl.includes('youtu.be');
  const videoId = isYoutube
    ? miniPlayerUrl.match(/[?&]v=([^&]+)/)?.[1] || miniPlayerUrl.split('/').pop()?.split('?')[0]
    : null;
  const isVixSrc = /(?:^https?:\/\/)?(?:www\.)?vixsrc\./i.test(miniPlayerUrl);

  const handleTogglePlay = () => {
    if (playerRef.current) {
      if (isPlaying) {
        playerRef.current.pauseVideo();
      } else {
        playerRef.current.playVideo();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handleToggleMute = () => {
    if (playerRef.current) {
      if (isMuted) {
        playerRef.current.unMute();
      } else {
        playerRef.current.mute();
      }
      setIsMuted(!isMuted);
    }
  };

  const handleCycleSize = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSize((prev) => (prev === 'mini' ? 'medium' : prev === 'medium' ? 'expanded' : 'mini'));
  };

  const handleFullscreen = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {
        setSize((prev) => (prev === 'expanded' ? 'mini' : 'expanded'));
      });
    }
  };

  const handleReturnToMovies = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMiniPlayerActive(false);
    navigate('/games-apps?play=cinema');
  };

  const getDimensions = () => {
    if (isTucked) return { width: 60, height: 120 };
    switch (size) {
      case 'expanded':
        return { width: 640, height: 360 };
      case 'medium':
        return { width: 520, height: 292 };
      default:
        return { width: 400, height: 225 };
    }
  };

  const dims = currentDims;
  const isRightCorner = corner.endsWith('right');

  return (
    <AnimatePresence>
      <motion.div
        ref={containerRef}
        data-hovered={isHovered ? 'true' : 'false'}
        onPointerEnter={() => setIsHovered(true)}
        onPointerMove={() => setIsHovered(true)}
        onPointerLeave={handlePointerLeave}
        onTouchStart={() => setIsHovered(true)}
        style={{ x: mvX, y: mvY }}
        initial={{ opacity: 0, scale: 0.82 }}
        animate={{
          opacity: 1,
          scale: 1,
          width: dims.width,
          height: dims.height,
          borderRadius: isTucked ? '14px' : '24px',
        }}
        exit={{ opacity: 0, scale: 0.7 }}
        drag={!isTucked}
        dragControls={dragControls}
        dragListener={false}
        dragMomentum={false}
        dragElastic={0.14}
        dragConstraints={{
          left: 12,
          right: Math.max(12, viewport.w - dims.width - 12),
          top: 12,
          bottom: Math.max(12, viewport.h - dims.height - 12),
        }}
        onDragEnd={handleDragEnd}
        transition={isLowQuality ? { duration: 0 } : { type: 'spring', damping: 26, stiffness: 280 }}
        className={`miniplayer-shell fixed top-0 left-0 z-[2000] overflow-hidden shadow-[0_40px_100px_-12px_rgba(0,0,0,0.8)] border border-white/15 backdrop-blur-[30px] bg-black/95 saturate-150 group ${
          isTucked ? 'cursor-pointer hover:scale-105' : 'p-[2px]'
        }`}
        onClick={() => isTucked && setIsTucked(false)}
      >
        {isTucked ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-pink-600 to-indigo-600">
            {isRightCorner ? (
              <ChevronLeft size={24} className="text-white animate-pulse" />
            ) : (
              <ChevronRight size={24} className="text-white animate-pulse" />
            )}
            <div className="w-1 h-12 bg-white/30 rounded-full" />
          </div>
        ) : (
          <div className="w-full h-full rounded-[22px] overflow-hidden relative bg-black">
            {/* Ambient Glow */}
            <div className="absolute -inset-20 bg-gradient-to-tr from-pink-500/20 via-indigo-500/20 to-cyan-500/20 blur-[60px] opacity-30 pointer-events-none" />

            {/* Header / Draggable Handle (Revealed on hover / focus) */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="miniplayer-hover-bar miniplayer-hover-bar-top absolute top-0 left-0 right-0 h-12 flex items-center justify-between px-3.5 z-50 bg-gradient-to-b from-black/90 via-black/60 to-transparent cursor-move"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 rounded-lg bg-white/15 backdrop-blur-md shrink-0">
                  <Move size={13} className="text-white" />
                </div>
                <span className="text-[10px] font-black text-white uppercase tracking-[0.16em] truncate max-w-[155px] drop-shadow-md">
                  {miniPlayerTitle || 'Galaxy Movies'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCycleSize}
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-all hover:scale-105 active:scale-95 border border-white/10 backdrop-blur-md cursor-pointer"
                  title="Resize Miniplayer"
                >
                  <Minus size={13} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsTucked(true);
                  }}
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-all hover:scale-105 active:scale-95 border border-white/10 backdrop-blur-md cursor-pointer"
                  title="Tuck to Side"
                >
                  <ChevronRight size={13} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSize((prev) => (prev === 'expanded' ? 'mini' : 'expanded'));
                  }}
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-all hover:scale-105 active:scale-95 border border-white/10 backdrop-blur-md cursor-pointer"
                  title="Toggle Large View"
                >
                  <Maximize2 size={13} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMiniPlayerActive(false);
                  }}
                  className="p-1.5 rounded-lg bg-red-500/30 hover:bg-red-500 text-white transition-all hover:scale-105 active:scale-95 border border-red-400/30 backdrop-blur-md cursor-pointer"
                  title="Close Miniplayer"
                >
                  <X size={13} />
                </button>
              </div>
            </div>

            {/* Video Content */}
            <div className="w-full h-full bg-black relative">
              {videoId ? (
                <YouTube
                  videoId={videoId}
                  opts={{
                    width: '100%',
                    height: '100%',
                    playerVars: {
                      autoplay: 1,
                      controls: 0,
                      modestbranding: 1,
                      rel: 0,
                    },
                  }}
                  onReady={(e) => {
                    playerRef.current = e.target;
                    if (isPlaying) e.target.playVideo();
                    if (isMuted) e.target.mute();
                  }}
                  onStateChange={(e) => {
                    setIsPlaying(e.data === 1);
                  }}
                  className="w-full h-full"
                  iframeClassName="w-full h-full pointer-events-none"
                />
              ) : miniPlayerUrl ? (
                <iframe
                  key={`${miniPlayerUrl}-${reloadKey}`}
                  src={miniPlayerUrl}
                  referrerPolicy={isVixSrc ? undefined : 'no-referrer'}
                  className="w-full h-full border-none"
                  allow="fullscreen; autoplay; encrypted-media; picture-in-picture; clipboard-write"
                  allowFullScreen
                />
              ) : null}

              {/* Controls Overlay */}
              {videoId ? (
                <div className="miniplayer-hover-bar miniplayer-hover-bar-bottom absolute inset-0 z-40 flex flex-col justify-end p-4 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none">
                  <div className="flex items-center justify-center gap-6 mb-2 pointer-events-auto">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (playerRef.current) playerRef.current.seekTo(playerRef.current.getCurrentTime() - 10);
                      }}
                      className="p-2 rounded-full hover:bg-white/10 text-white transition-all active:scale-90 cursor-pointer"
                    >
                      <SkipBack size={20} fill="currentColor" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTogglePlay();
                      }}
                      className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center hover:scale-110 active:scale-95 transition-all shadow-xl cursor-pointer"
                    >
                      {isPlaying ? <Pause size={24} fill="currentColor" /> : <Play size={24} className="ml-1" fill="currentColor" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (playerRef.current) playerRef.current.seekTo(playerRef.current.getCurrentTime() + 10);
                      }}
                      className="p-2 rounded-full hover:bg-white/10 text-white transition-all active:scale-90 cursor-pointer"
                    >
                      <SkipForward size={20} fill="currentColor" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between pointer-events-auto">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleMute();
                      }}
                      className="p-2 rounded-full hover:bg-white/10 text-white transition-all cursor-pointer"
                    >
                      {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                    </button>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black uppercase tracking-widest text-white/40">HD Active</span>
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="miniplayer-hover-bar miniplayer-hover-bar-bottom absolute bottom-0 left-0 right-0 z-50 px-3 py-2 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center justify-between gap-2 pointer-events-none">
                  <div className="flex items-center gap-1.5 pointer-events-auto">
                    <button
                      type="button"
                      onClick={handleReturnToMovies}
                      className="px-2.5 py-1 rounded-lg bg-purple-600/85 hover:bg-purple-500 text-white text-[10px] font-bold flex items-center gap-1.5 transition-all shadow-md cursor-pointer"
                      title="Open Galaxy Movies"
                    >
                      <Tv size={12} />
                      <span>Back to Movies</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReloadKey((k) => k + 1);
                      }}
                      className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-all border border-white/10 cursor-pointer"
                      title="Reload Stream"
                    >
                      <RotateCcw size={12} />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 pointer-events-auto">
                    <button
                      type="button"
                      onClick={handleCycleSize}
                      className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[10px] font-bold uppercase tracking-wider border border-white/10 transition-all cursor-pointer"
                      title="Cycle Size"
                    >
                      {size}
                    </button>
                    <button
                      type="button"
                      onClick={handleFullscreen}
                      className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-all border border-white/10 cursor-pointer"
                      title="Fullscreen"
                    >
                      <Maximize size={12} />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Glossy Border */}
            <div className="absolute inset-0 border border-white/10 rounded-[22px] pointer-events-none z-50" />
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
