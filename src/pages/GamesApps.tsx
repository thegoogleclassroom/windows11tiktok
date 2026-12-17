import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Gamepad2,
  AlertCircle,
  Play,
  Square,
  LayoutGrid,
  Users,
  Lightbulb,
  X,
  Send,
  AlertTriangle,
  Search,
  Scale,
  Mail,
  Copy,
  Check,
  Clock,
  ShieldCheck,
  FileText,
  ArrowLeft,
  Trash2,
  Heart,
  Volume2,
  VolumeX,
  Maximize2,
  Eye,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Share2,
  Compass,
  Star,
  Dices,
  ChevronLeft,
  ChevronRight,
  Sun,
  ExternalLink,
} from 'lucide-react';
import {
  subscribeToAppSettings,
  getUsers,
  updateUserGame,
  submitSuggestion,
  updateUserListeningState,
  getGameData,
  saveGameData,
  isReadQuotaBlocked,
} from '../lib/db';
import { useAppStore } from '../store';
import { User, AppSuggestion } from '../types';
import { GAMES, APPS, GameItem } from '../data/games';

// Preserved HTTPS link for later developer reference (iframe & redirect disabled)
export const SAVED_GTA_IFRAME_URL = 'https://gta5-87g.pages.dev/?low=1&fps=30&res=1280x720';

type CatalogStatsPayload = {
  views: Record<string, number>;
  likes: Record<string, string[]>;
};

const STATS_STORAGE_KEY = 'ct_playground_stats_v1';
const VOLUME_STORAGE_KEY = 'ct_playground_volume_v1';
const RECENT_GAMES_KEY = 'ct_recent_games_v1';
const FAVORITE_GAMES_KEY = 'ct_favorite_games_v1';
const AMBIENT_GLOW_KEY = 'ct_theater_ambient_glow_v1';
const CATALOG_STATS_DOC_USER = 'system';
const CATALOG_STATS_DOC_GAME = 'playground_stats';

const CATEGORY_LIST = [
  'All',
  'Multiplayer',
  'Sandbox',
  'Action',
  'Racing',
  'Rhythm',
  'Sports',
  'Horror',
  'Puzzle',
  'Strategy',
  'Fighting',
  'Idle',
  'Building',
];

const SIMILAR_GENRE_CARDS = [
  {
    category: 'Sandbox',
    title: 'Sandbox & Building',
    subtitle: 'Craft worlds, test ragdoll physics, and experiment without limits.',
    accent: 'from-emerald-500/20 to-teal-500/5 border-emerald-500/25',
  },
  {
    category: 'Rhythm',
    title: 'Rhythm & Music',
    subtitle: 'Lock into the beat with geometry gauntlets, piano tiles, and FNF mods.',
    accent: 'from-pink-500/20 to-rose-500/5 border-pink-500/25',
  },
  {
    category: 'Racing',
    title: 'Racing & Drift',
    subtitle: 'Chain long drifts, tune JDM rides, and set track-builder records.',
    accent: 'from-sky-500/20 to-blue-500/5 border-sky-500/25',
  },
  {
    category: 'Sports',
    title: 'Sports & Arcade',
    subtitle: 'Coach Retro Bowl dynasties or battle friends on the blacktop.',
    accent: 'from-amber-500/20 to-orange-500/5 border-amber-500/25',
  },
  {
    category: 'Horror',
    title: 'Horror & Stealth',
    subtitle: 'Survive late-night shifts, escape locked houses, and crack eerie mysteries.',
    accent: 'from-purple-500/20 to-indigo-500/5 border-purple-500/25',
  },
  {
    category: 'Multiplayer',
    title: 'Multiplayer & IO',
    subtitle: 'Quick rounds built to jump in with classmates and friends right away.',
    accent: 'from-cyan-500/20 to-blue-500/5 border-cyan-500/25',
  },
];

function formatCompactCount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.floor(value));
}

function getFallbackCover(item: GameItem): string {
  return `https://i.ytimg.com/vi/${item.youtubeTrailerId}/hqdefault.jpg`;
}

function getAppAccentClasses(color?: string) {
  switch (color) {
    case 'cyan':
      return {
        border: 'border-cyan-500/35 hover:border-cyan-400/75',
        glow: 'from-cyan-500/20 via-sky-500/5 to-transparent',
        badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
        button: 'bg-cyan-500 hover:bg-cyan-400 text-zinc-950',
      };
    case 'pink':
      return {
        border: 'border-pink-500/35 hover:border-pink-400/75',
        glow: 'from-pink-500/20 via-rose-500/5 to-transparent',
        badge: 'bg-pink-500/15 text-pink-300 border-pink-400/30',
        button: 'bg-pink-500 hover:bg-pink-400 text-white',
      };
    case 'yellow':
      return {
        border: 'border-amber-400/40 hover:border-amber-300/80',
        glow: 'from-amber-400/20 via-yellow-500/5 to-transparent',
        badge: 'bg-amber-400/15 text-amber-300 border-amber-400/30',
        button: 'bg-amber-400 hover:bg-amber-300 text-zinc-950',
      };
    case 'orange':
      return {
        border: 'border-orange-500/40 hover:border-orange-400/80',
        glow: 'from-orange-500/22 via-amber-500/5 to-transparent',
        badge: 'bg-orange-500/15 text-orange-300 border-orange-400/30',
        button: 'bg-orange-500 hover:bg-orange-400 text-white',
      };
    case 'blue':
      return {
        border: 'border-sky-500/40 hover:border-sky-400/80',
        glow: 'from-sky-500/22 via-blue-600/5 to-transparent',
        badge: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
        button: 'bg-sky-500 hover:bg-sky-400 text-zinc-950',
      };
    default:
      return {
        border: 'border-indigo-500/35 hover:border-indigo-400/75',
        glow: 'from-indigo-500/20 via-purple-500/5 to-transparent',
        badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30',
        button: 'bg-indigo-500 hover:bg-indigo-400 text-white',
      };
  }
}

function getGuestVoterKey(): string {
  try {
    const existing = localStorage.getItem('ct_guest_game_voter');
    if (existing) return existing;
    const created = `guest_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem('ct_guest_game_voter', created);
    return created;
  } catch {
    return 'guest_local';
  }
}

function loadLocalStats(): CatalogStatsPayload {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        views: parsed?.views && typeof parsed.views === 'object' ? parsed.views : {},
        likes: parsed?.likes && typeof parsed.likes === 'object' ? parsed.likes : {},
      };
    }
  } catch {}
  return { views: {}, likes: {} };
}

function persistLocalStats(stats: CatalogStatsPayload) {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {}
}

function mergeStats(a: CatalogStatsPayload, b: CatalogStatsPayload): CatalogStatsPayload {
  const views: Record<string, number> = { ...a.views };
  for (const [k, v] of Object.entries(b.views || {})) {
    views[k] = Math.max(views[k] || 0, Number(v) || 0);
  }
  const likes: Record<string, string[]> = { ...a.likes };
  for (const [k, list] of Object.entries(b.likes || {})) {
    const existing = Array.isArray(likes[k]) ? likes[k] : [];
    const incoming = Array.isArray(list) ? list : [];
    likes[k] = Array.from(new Set([...existing, ...incoming]));
  }
  return { views, likes };
}

function applyVolumeToIframe(iframe: HTMLIFrameElement | null, volume: number, muted: boolean) {
  if (!iframe) return;
  const effectiveVolume = muted ? 0 : Math.max(0, Math.min(1, volume));
  try {
    iframe.contentWindow?.postMessage(
      { type: 'CENTRALTOK_VOLUME', volume: effectiveVolume, muted },
      '*'
    );
  } catch {}

  try {
    const doc = iframe.contentDocument;
    if (!doc) return;
    const mediaEls = doc.querySelectorAll('audio, video');
    mediaEls.forEach((node) => {
      const el = node as HTMLMediaElement;
      el.muted = muted || effectiveVolume === 0;
      el.volume = effectiveVolume;
    });
  } catch {
    // Cross-origin iframes (e.g. skribbl.io, snapchat) block DOM access silently
  }
}

export function AppsPage() {
  return <GamesApps initialMode="apps" />;
}

export function GamesApps({ initialMode = 'games' }: { initialMode?: 'games' | 'apps' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    currentUser,
    isGameActive,
    setIsGameActive,
    activeGameUrl,
    setActiveGameUrl,
    activeGameTitle,
    setActiveGameTitle,
    setMiniPlayerActive,
    miniPlayerUrl,
    setMiniPlayerUrl,
    setMiniPlayerTitle,
    panicMode,
    panicKeyMode,
    togglePanicMode,
    qualityMode,
    isStoryModeFullscreen,
    setIsStoryModeFullscreen,
  } = useAppStore();

  const isLowQuality = qualityMode === 'low';
  const isAppsMode = initialMode === 'apps';

  const [isCrashed, setIsCrashed] = useState(false);
  const [crashGraceSeconds, setCrashGraceSeconds] = useState<number | null>(null);
  const [crashEnforced, setCrashEnforced] = useState(false);
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [previewVideoId, setPreviewVideoId] = useState<string | null>(null);
  const [expandedDescIds, setExpandedDescIds] = useState<Record<string, boolean>>({});
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [showSuggestModal, setShowSuggestModal] = useState(false);
  const [suggestionData, setSuggestionData] = useState({
    name: '',
    type: (isAppsMode ? 'app' : 'game') as 'game' | 'app',
    description: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [suggestFeedback, setSuggestFeedback] = useState<string | null>(null);
  const [gtaFlowStep, setGtaFlowStep] = useState<'idle' | 'removed_notice'>('idle');
  const [gtaRedirectCountdown, setGtaRedirectCountdown] = useState(12);
  const [gtaModalSpinning, setGtaModalSpinning] = useState(false);
  const [gtaCardPhase, setGtaCardPhase] = useState<'visible' | 'spinning' | 'gone'>('visible');
  const [gameSearchQuery, setGameSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Feature #1 & #2 & UI #1 & UI #2 & Anim #2 state
  const [recentIds, setRecentIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_GAMES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITE_GAMES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [shelfTab, setShelfTab] = useState<'recent' | 'favorites'>(() => {
    try {
      const rawRecent = localStorage.getItem(RECENT_GAMES_KEY);
      const parsedRecent = rawRecent ? JSON.parse(rawRecent) : [];
      if (Array.isArray(parsedRecent) && parsedRecent.length > 0) return 'recent';
      return 'favorites';
    } catch {
      return 'recent';
    }
  });
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [spotlightPaused, setSpotlightPaused] = useState(false);
  const [ambientGlow, setAmbientGlow] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AMBIENT_GLOW_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [showRouletteModal, setShowRouletteModal] = useState(false);
  const [rouletteTrack, setRouletteTrack] = useState<GameItem[]>([]);
  const [rouletteWinnerIndex, setRouletteWinnerIndex] = useState(18);
  const [rouletteSpinId, setRouletteSpinId] = useState(0);
  const [rouletteSettled, setRouletteSettled] = useState(false);

  // Theater & Fullscreen controls
  const [isPlayerFullscreen, setIsPlayerFullscreen] = useState(false);
  const [playerVolume, setPlayerVolume] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(VOLUME_STORAGE_KEY));
      return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 0.85;
    } catch {
      return 0.85;
    }
  });
  const [isPlayerMuted, setIsPlayerMuted] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState('');

  // Shared views & likes stats
  const [catalogStats, setCatalogStats] = useState<CatalogStatsPayload>(() => loadLocalStats());

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const theaterScrollRef = useRef<HTMLDivElement | null>(null);
  const iframeObserverRef = useRef<MutationObserver | null>(null);
  const iframePanicCleanupRef = useRef<(() => void) | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gridTopRef = useRef<HTMLDivElement | null>(null);
  const panicModeRef = useRef(panicMode);
  panicModeRef.current = panicMode;
  const panicKeyModeRef = useRef(panicKeyMode);
  panicKeyModeRef.current = panicKeyMode;
  const togglePanicModeRef = useRef(togglePanicMode);
  togglePanicModeRef.current = togglePanicMode;
  const voterId = currentUser?.id || getGuestVoterKey();

  const allCatalogItems = useMemo(() => [...GAMES, ...APPS], []);

  const activeItem = useMemo<GameItem | null>(() => {
    if (!isGameActive) return null;
    const match = allCatalogItems.find(
      (item) =>
        (activeGameUrl && item.url === activeGameUrl) ||
        (activeGameTitle && item.title === activeGameTitle)
    );
    if (match) return match;
    if (activeGameTitle || activeGameUrl) {
      return {
        id: 'custom-active',
        title: activeGameTitle || 'Game Player',
        url: activeGameUrl,
        category: 'Arcade',
        color: 'indigo',
        creator: 'GalaxyTok Playground',
        description: 'Interactive web experience running inside GalaxyTok Playground.',
        youtubeTrailerId: 'MmB9b5njVbA',
        tags: ['Web', 'Arcade'],
      };
    }
    return null;
  }, [isGameActive, activeGameUrl, activeGameTitle, allCatalogItems]);

  const isStoryMode = Boolean(
    isGameActive &&
      (activeItem?.id === 'minecraft-story-mode' ||
        activeGameTitle === 'Minecraft: Story Mode' ||
        activeGameUrl.includes('Minecraft_ Story Mode'))
  );
  const isStoryModeFullscreenActive = isStoryMode && isPlayerFullscreen;

  useEffect(() => {
    setIsStoryModeFullscreen(isStoryModeFullscreenActive);
  }, [isStoryModeFullscreenActive, setIsStoryModeFullscreen]);

  useEffect(() => {
    return () => {
      setIsStoryModeFullscreen(false);
    };
  }, [setIsStoryModeFullscreen]);

  const spotlightItems = useMemo(() => {
    const newOnes = GAMES.filter((g) => g.isNew && g.id !== 'gta-5-6');
    return newOnes.length > 0 ? newOnes : GAMES.slice(0, 5);
  }, []);

  const recentItems = useMemo(() => {
    const allowedSet = new Set((isAppsMode ? APPS : GAMES).map((i) => i.id));
    return recentIds
      .filter((id) => allowedSet.has(id))
      .map((id) => allCatalogItems.find((item) => item.id === id))
      .filter((item): item is GameItem => Boolean(item) && item.id !== 'gta-5-6');
  }, [recentIds, allCatalogItems, isAppsMode]);

  const favoriteItems = useMemo(() => {
    const allowedSet = new Set((isAppsMode ? APPS : GAMES).map((i) => i.id));
    return favoriteIds
      .filter((id) => allowedSet.has(id))
      .map((id) => allCatalogItems.find((item) => item.id === id))
      .filter((item): item is GameItem => Boolean(item) && item.id !== 'gta-5-6');
  }, [favoriteIds, allCatalogItems, isAppsMode]);

  useEffect(() => {
    setSuggestionData((prev) => ({ ...prev, type: isAppsMode ? 'app' : 'game' }));
  }, [isAppsMode]);

  // Auto-advance spotlight banner
  useEffect(() => {
    if (isGameActive || isAppsMode || spotlightPaused || spotlightItems.length <= 1) return;
    const timer = setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % spotlightItems.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [isGameActive, isAppsMode, spotlightPaused, spotlightItems.length]);

  useEffect(() => {
    try {
      localStorage.setItem(AMBIENT_GLOW_KEY, ambientGlow ? 'true' : 'false');
    } catch {}
  }, [ambientGlow]);

  // Load shared game stats from Firestore once on mount
  useEffect(() => {
    let active = true;
    getGameData(CATALOG_STATS_DOC_USER, CATALOG_STATS_DOC_GAME)
      .then((raw) => {
        if (!active || !raw) return;
        const remote = JSON.parse(raw) as CatalogStatsPayload;
        setCatalogStats((prev) => {
          const merged = mergeStats(prev, remote);
          persistLocalStats(merged);
          return merged;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Debounced hover preview for trailer playback so fast cursor sweeps stay light
  useEffect(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (!hoveredItem) {
      setPreviewVideoId(null);
      return;
    }
    hoverTimerRef.current = setTimeout(() => {
      setPreviewVideoId(hoveredItem);
    }, 200);

    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    };
  }, [hoveredItem]);

  useEffect(() => {
    if (isStoryModeFullscreen) return;

    const unsub = subscribeToAppSettings((settings) => {
      setIsCrashed(Boolean(settings.gamesAppsCrashed || settings.serverCrashed));
    });

    const fetchAllUsers = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (isReadQuotaBlocked()) return;
      try {
        const users = await getUsers();
        setAllUsers(users);
      } catch {}
    };
    fetchAllUsers();

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'CINEMA_PLAYING') {
        setMiniPlayerTitle(event.data.title);
        setMiniPlayerUrl(event.data.url);
      } else if (event.data?.type === 'CINEMA_MINIMIZE') {
        handleExit();
      }
    };

    window.addEventListener('message', handleMessage);

    return () => {
      unsub();
      window.removeEventListener('message', handleMessage);
    };
  }, [isStoryModeFullscreen]);

  const isParentTypingFocused = () => {
    if (showSuggestModal || gtaFlowStep === 'removed_notice') return true;
    const active = document.activeElement;
    if (!active) return false;
    const tag = active.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      const inputType = ((active as HTMLInputElement).type || '').toLowerCase();
      // Allow reclaiming focus from range sliders (e.g. volume), but never from text/search inputs
      return inputType !== 'range' && inputType !== 'button' && inputType !== 'checkbox';
    }
    if ((active as HTMLElement).isContentEditable) return true;
    return false;
  };

  const focusGameIframe = (force = false) => {
    if (panicModeRef.current) return;
    const iframe = iframeRef.current;
    if (!iframe) return;
    if (!force && isParentTypingFocused()) return;

    try {
      iframe.focus({ preventScroll: true });
    } catch {
      try {
        iframe.focus();
      } catch {}
    }

    try {
      iframe.contentWindow?.focus();
    } catch {}

    try {
      const doc = iframe.contentDocument;
      if (!doc) return;
      if (doc.documentElement) {
        doc.documentElement.style.overscrollBehavior = 'contain';
      }
      if (doc.body) {
        doc.body.style.overscrollBehavior = 'contain';
      }
      const innerActive = doc.activeElement;
      const innerTag = innerActive?.tagName;
      if (
        innerTag === 'INPUT' ||
        innerTag === 'TEXTAREA' ||
        innerTag === 'SELECT' ||
        (innerActive as HTMLElement | null)?.isContentEditable
      ) {
        return;
      }
      const canvas = doc.querySelector('canvas');
      if (canvas instanceof HTMLElement) {
        if (!canvas.hasAttribute('tabindex')) {
          canvas.setAttribute('tabindex', '-1');
        }
        canvas.focus({ preventScroll: true });
      }
    } catch {
      // Cross-origin iframes disallow contentDocument access silently
    }
  };

  const attachSameOriginIframeObserver = () => {
    if (iframeObserverRef.current) {
      iframeObserverRef.current.disconnect();
      iframeObserverRef.current = null;
    }
    if (iframePanicCleanupRef.current) {
      iframePanicCleanupRef.current();
      iframePanicCleanupRef.current = null;
    }
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const win = iframe.contentWindow;
      if (win && !isStoryMode) {
        const onIframeKeyDown = (e: KeyboardEvent) => {
          if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
          const mode = panicKeyModeRef.current;
          const isBackquote = e.code === 'Backquote' || e.key === '`';
          const isTab = e.code === 'Tab' || e.key === 'Tab';
          const matchesMode =
            (isBackquote && (mode === 'both' || mode === 'backquote')) ||
            (isTab && (mode === 'both' || mode === 'tab'));
          if (!matchesMode) return;

          const activeEl = iframe.contentDocument?.activeElement as HTMLElement | null;
          const tag = activeEl?.tagName;
          const isInnerInput =
            tag === 'TEXTAREA' ||
            tag === 'SELECT' ||
            Boolean(activeEl?.isContentEditable) ||
            (tag === 'INPUT' &&
              !['range', 'button', 'checkbox', 'radio', 'submit'].includes(
                ((activeEl as HTMLInputElement).type || '').toLowerCase()
              ));

          if (isInnerInput && !panicModeRef.current) return;

          e.preventDefault();
          e.stopPropagation();
          try {
            window.focus();
          } catch {}
          togglePanicModeRef.current();
        };
        win.addEventListener('keydown', onIframeKeyDown, { capture: true });
        iframePanicCleanupRef.current = () => {
          try {
            win.removeEventListener('keydown', onIframeKeyDown, { capture: true });
          } catch {}
        };
      }

      const doc = iframe.contentDocument;
      if (!doc?.body) return;
      if (doc.documentElement) {
        doc.documentElement.style.overscrollBehavior = 'contain';
      }
      doc.body.style.overscrollBehavior = 'contain';

      let focusedCanvasOnce = Boolean(doc.querySelector('canvas'));
      if (!focusedCanvasOnce && !isStoryModeFullscreen) {
        const observer = new MutationObserver(() => {
          const canvas = doc.querySelector('canvas');
          if (canvas && !focusedCanvasOnce) {
            focusedCanvasOnce = true;
            observer.disconnect();
            if (iframeObserverRef.current === observer) {
              iframeObserverRef.current = null;
            }
            focusGameIframe();
          }
        });
        observer.observe(doc.body, { childList: true, subtree: true });
        iframeObserverRef.current = observer;
      }
    } catch {
      // Cross-origin iframes disallow contentDocument/contentWindow keydown access silently
    }
  };

  // Focus active game iframe cleanly when a game opens or changes
  useEffect(() => {
    if (!isGameActive || !activeGameUrl) {
      if (iframeObserverRef.current) {
        iframeObserverRef.current.disconnect();
        iframeObserverRef.current = null;
      }
      if (iframePanicCleanupRef.current) {
        iframePanicCleanupRef.current();
        iframePanicCleanupRef.current = null;
      }
      return;
    }

    theaterScrollRef.current?.scrollTo({ top: 0 });
    const rafId = requestAnimationFrame(() => focusGameIframe());
    const t1 = setTimeout(() => focusGameIframe(), 150);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(t1);
      if (iframeObserverRef.current) {
        iframeObserverRef.current.disconnect();
        iframeObserverRef.current = null;
      }
      if (iframePanicCleanupRef.current) {
        iframePanicCleanupRef.current();
        iframePanicCleanupRef.current = null;
      }
    };
  }, [isGameActive, activeGameUrl]);

  // Re-focus game canvas cleanly when exiting Boss Key panic mode
  useEffect(() => {
    if (!panicMode && isGameActive && activeGameUrl) {
      const id = setTimeout(() => focusGameIframe(true), 80);
      return () => clearTimeout(id);
    }
  }, [panicMode, isGameActive, activeGameUrl]);

  // Prevent host scrolling / stray focus from swallowing WASD, Space, or Arrow keys during gameplay
  useEffect(() => {
    if (!isGameActive || isStoryModeFullscreen) return;

    const GAMEPLAY_CODES = new Set([
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'Space',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'ShiftLeft',
      'ShiftRight',
      'KeyE',
      'KeyQ',
      'KeyR',
      'KeyF',
      'Digit1',
      'Digit2',
      'Digit3',
      'Digit4',
      'Digit5',
      'Digit6',
      'Digit7',
      'Digit8',
      'Digit9',
    ]);

    const SCROLL_KEYS = new Set([
      'Space',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'PageUp',
      'PageDown',
    ]);

    const onCaptureKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') return;
      if (isParentTypingFocused()) return;

      const targetEl = e.target as HTMLElement | null;
      if (targetEl) {
        const tag = targetEl.tagName;
        if (tag === 'TEXTAREA' || tag === 'SELECT' || targetEl.isContentEditable) return;
        if (tag === 'INPUT') {
          const inputType = ((targetEl as HTMLInputElement).type || '').toLowerCase();
          if (inputType !== 'range' && inputType !== 'button' && inputType !== 'checkbox') return;
        }
      }

      if (document.activeElement !== iframeRef.current) {
        if (SCROLL_KEYS.has(e.code) || SCROLL_KEYS.has(e.key)) {
          e.preventDefault();
        }
        if (GAMEPLAY_CODES.has(e.code)) {
          if (targetEl && targetEl !== document.body && typeof targetEl.blur === 'function') {
            targetEl.blur();
          }
          focusGameIframe(true);
        }
      }
    };

    window.addEventListener('keydown', onCaptureKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', onCaptureKeyDown, { capture: true });
    };
  }, [isGameActive, showSuggestModal, gtaFlowStep, isStoryModeFullscreen]);

  // Disconnect any lingering DOM observer cleanly when Story Mode enters fullscreen
  useEffect(() => {
    if (isStoryModeFullscreen && iframeObserverRef.current) {
      iframeObserverRef.current.disconnect();
      iframeObserverRef.current = null;
    }
  }, [isStoryModeFullscreen]);

  const syncIframeViewport = (isFull: boolean) => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    try {
      iframe.contentWindow?.postMessage(
        { type: 'CENTRALTOK_FULLSCREEN', fullscreen: isFull },
        '*'
      );
    } catch {}

    try {
      const win = iframe.contentWindow;
      const doc = iframe.contentDocument;
      if (!win || !doc || !doc.body) return;

      const styleId = 'gt-fullscreen-scale-style';
      let styleEl = doc.getElementById(styleId) as HTMLStyleElement | null;

      if (isFull) {
        if (!styleEl) {
          styleEl = doc.createElement('style');
          styleEl.id = styleId;
          styleEl.textContent = `
            html, body {
              width: 100vw !important;
              height: 100vh !important;
              margin: 0 !important;
              padding: 0 !important;
              overflow: hidden !important;
              background: #000000 !important;
            }
            #unity-container, #unityContainer, #gameContainer, .webgl-content, #openfl-content {
              position: fixed !important;
              inset: 0 !important;
              left: 0 !important;
              top: 0 !important;
              width: 100vw !important;
              height: 100vh !important;
              max-width: 100vw !important;
              max-height: 100vh !important;
              margin: 0 !important;
              padding: 0 !important;
              transform: none !important;
              display: flex !important;
              align-items: center !important;
              justify-content: center !important;
              background: #000000 !important;
            }
          `;
          (doc.head || doc.documentElement).appendChild(styleEl);
        }

        const containers = doc.querySelectorAll('#unityContainer, #unity-container, #gameContainer, .webgl-content');
        containers.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (!node.dataset.gtOrigFsStyleSaved) {
            node.dataset.gtOrigFsStyleSaved = '1';
            node.dataset.gtOrigW = node.style.width || '';
            node.dataset.gtOrigH = node.style.height || '';
            node.dataset.gtOrigTransform = node.style.transform || '';
          }
          node.style.width = '100vw';
          node.style.height = '100vh';
          node.style.transform = 'none';
        });

        try {
          win.dispatchEvent(new Event('resize'));
        } catch {}

        requestAnimationFrame(() => {
          try {
            const winW = win.innerWidth || doc.documentElement.clientWidth || iframe.clientWidth;
            const winH = win.innerHeight || doc.documentElement.clientHeight || iframe.clientHeight;
            if (!winW || !winH) return;

            const canvas = doc.querySelector('#unity-canvas, #MMFCanvas, #canvas, canvas');
            if (!(canvas instanceof HTMLElement)) return;

            const rect = canvas.getBoundingClientRect();
            if (!canvas.dataset.gtOrigCanvasSaved) {
              canvas.dataset.gtOrigCanvasSaved = '1';
              canvas.dataset.gtOrigWidth = canvas.style.width || '';
              canvas.dataset.gtOrigHeight = canvas.style.height || '';
              canvas.dataset.gtOrigMaxW = canvas.style.maxWidth || '';
              canvas.dataset.gtOrigMaxH = canvas.style.maxHeight || '';
              canvas.dataset.gtOrigPos = canvas.style.position || '';
              canvas.dataset.gtOrigLeft = canvas.style.left || '';
              canvas.dataset.gtOrigTop = canvas.style.top || '';
              canvas.dataset.gtOrigTransform = canvas.style.transform || '';
              const baseW = rect.width > 10 ? rect.width : Number((canvas as HTMLCanvasElement).width) || 16;
              const baseH = rect.height > 10 ? rect.height : Number((canvas as HTMLCanvasElement).height) || 9;
              canvas.dataset.gtOrigAspect = String(baseW / Math.max(1, baseH));
            }

            const fillsWidth = rect.width >= winW * 0.94 && rect.height <= winH + 4;
            const fillsHeight = rect.height >= winH * 0.94 && rect.width <= winW + 4;
            const overflows = rect.width > winW + 4 || rect.height > winH + 4;

            if ((!fillsWidth && !fillsHeight) || overflows) {
              const savedAspect = Number(canvas.dataset.gtOrigAspect);
              const aspect = Number.isFinite(savedAspect) && savedAspect > 0 ? savedAspect : 16 / 9;
              const targetW = Math.max(1, Math.round(Math.min(winW, winH * aspect)));
              const targetH = Math.max(1, Math.round(Math.min(winH, winW / aspect)));
              canvas.style.width = `${targetW}px`;
              canvas.style.height = `${targetH}px`;
              canvas.style.maxWidth = '100vw';
              canvas.style.maxHeight = '100vh';
              if (canvas.style.transform && canvas.style.transform.includes('translate')) {
                canvas.style.transform = 'none';
              }
            }
          } catch {}
        });
      } else {
        if (styleEl) styleEl.remove();

        const containers = doc.querySelectorAll('[data-gt-orig-fs-style-saved="1"]');
        containers.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          node.style.width = node.dataset.gtOrigW || '';
          node.style.height = node.dataset.gtOrigH || '';
          node.style.transform = node.dataset.gtOrigTransform || '';
          delete node.dataset.gtOrigFsStyleSaved;
        });

        const canvases = doc.querySelectorAll('[data-gt-orig-canvas-saved="1"]');
        canvases.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          node.style.width = node.dataset.gtOrigWidth || '';
          node.style.height = node.dataset.gtOrigHeight || '';
          node.style.maxWidth = node.dataset.gtOrigMaxW || '';
          node.style.maxHeight = node.dataset.gtOrigMaxH || '';
          node.style.position = node.dataset.gtOrigPos || '';
          node.style.left = node.dataset.gtOrigLeft || '';
          node.style.top = node.dataset.gtOrigTop || '';
          node.style.transform = node.dataset.gtOrigTransform || '';
          delete node.dataset.gtOrigCanvasSaved;
        });

        try {
          win.dispatchEvent(new Event('resize'));
        } catch {}
      }
    } catch {
      // Cross-origin iframes cannot be mutated directly
    }
  };

  // Sync HTML attribute and iframe canvas/layout sizing reliably when fullscreen toggles or resizes
  useEffect(() => {
    const htmlEl = document.documentElement;
    if (isGameActive && isPlayerFullscreen) {
      htmlEl.setAttribute('data-game-fullscreen', 'true');
    } else {
      htmlEl.removeAttribute('data-game-fullscreen');
    }

    if (!isGameActive) return;

    const runSync = () => syncIframeViewport(isPlayerFullscreen);
    runSync();
    const t1 = setTimeout(runSync, 60);
    const t2 = setTimeout(runSync, 180);
    const t3 = setTimeout(runSync, 420);
    const t4 = setTimeout(runSync, 850);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && playerContainerRef.current) {
      ro = new ResizeObserver(() => {
        if (isPlayerFullscreen || document.fullscreenElement) {
          syncIframeViewport(true);
        } else {
          syncIframeViewport(false);
        }
      });
      ro.observe(playerContainerRef.current);
    }

    const onWindowResize = () => syncIframeViewport(isPlayerFullscreen || Boolean(document.fullscreenElement));
    window.addEventListener('resize', onWindowResize);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      ro?.disconnect();
      window.removeEventListener('resize', onWindowResize);
    };
  }, [isGameActive, isPlayerFullscreen, activeGameUrl]);

  useEffect(() => {
    return () => {
      document.documentElement.removeAttribute('data-game-fullscreen');
    };
  }, []);

  // Sync native browser Fullscreen changes (Esc key or in-game fullscreen triggers)
  useEffect(() => {
    const onFullscreenChange = () => {
      const hasNativeFs = Boolean(
        document.fullscreenElement ||
          (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement
      );
      if (hasNativeFs) {
        if (isGameActive) {
          setIsPlayerFullscreen(true);
          syncIframeViewport(true);
        }
      } else {
        setIsPlayerFullscreen(false);
        if (isGameActive) {
          syncIframeViewport(false);
        }
      }
      if (isGameActive) {
        requestAnimationFrame(() => focusGameIframe());
        setTimeout(() => syncIframeViewport(hasNativeFs), 120);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isPlayerFullscreen && !document.fullscreenElement) {
        setIsPlayerFullscreen(false);
        syncIframeViewport(false);
        if (isGameActive) {
          requestAnimationFrame(() => focusGameIframe());
        }
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isPlayerFullscreen, isGameActive]);

  // Apply volume & mute changes smoothly to active iframe (also auto-mute in Boss Key panicMode)
  useEffect(() => {
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(playerVolume));
    } catch {}
    if (!isGameActive) return;
    const effectiveMuted = isPlayerMuted || panicMode;
    applyVolumeToIframe(iframeRef.current, playerVolume, effectiveMuted);
    if (isStoryModeFullscreen) return;
    const interval = setInterval(() => {
      applyVolumeToIframe(iframeRef.current, playerVolume, effectiveMuted);
    }, 1500);
    return () => clearInterval(interval);
  }, [isGameActive, activeGameUrl, playerVolume, isPlayerMuted, panicMode, isStoryModeFullscreen]);

  // Support direct ?play=<gameId> link
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const playId = params.get('play');
    if (!playId) return;
    const target = allCatalogItems.find((g) => g.id === playId);
    if (target && (!isGameActive || activeGameTitle !== target.title)) {
      if (target.id === 'gta-5-6') {
        setGtaFlowStep('removed_notice');
      } else {
        void launchItem(target);
      }
    }
  }, [location.search]);

  const recordGameView = (gameId: string) => {
    setCatalogStats((prev) => {
      const next: CatalogStatsPayload = {
        ...prev,
        views: {
          ...prev.views,
          [gameId]: (prev.views[gameId] || 0) + 1,
        },
      };
      persistLocalStats(next);
      void saveGameData(CATALOG_STATS_DOC_USER, CATALOG_STATS_DOC_GAME, JSON.stringify(next)).catch(
        () => {}
      );
      return next;
    });
  };

  const toggleLikeGame = (gameId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setCatalogStats((prev) => {
      const existing = Array.isArray(prev.likes[gameId]) ? prev.likes[gameId] : [];
      const alreadyLiked = existing.includes(voterId);
      const updatedList = alreadyLiked
        ? existing.filter((id) => id !== voterId)
        : [...existing, voterId];
      const next: CatalogStatsPayload = {
        ...prev,
        likes: {
          ...prev.likes,
          [gameId]: updatedList,
        },
      };
      persistLocalStats(next);
      void saveGameData(CATALOG_STATS_DOC_USER, CATALOG_STATS_DOC_GAME, JSON.stringify(next)).catch(
        () => {}
      );
      return next;
    });
  };

  const toggleFavoriteGame = (gameId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setFavoriteIds((prev) => {
      const exists = prev.includes(gameId);
      const next = exists ? prev.filter((id) => id !== gameId) : [gameId, ...prev];
      try {
        localStorage.setItem(FAVORITE_GAMES_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const openMysteryRoulette = () => {
    const poolSource = isAppsMode ? APPS : GAMES;
    const pool = poolSource.filter((g) => g.id !== 'gta-5-6');
    if (pool.length === 0) return;

    const totalCards = 24;
    const winnerIdx = 18;
    const track: GameItem[] = [];
    for (let i = 0; i < totalCards; i++) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      track.push(pick);
    }
    // Ensure winner isn't identical to previous spin winner if possible
    const currentWinner = rouletteTrack[rouletteWinnerIndex];
    if (pool.length > 1 && currentWinner && track[winnerIdx].id === currentWinner.id) {
      const alternatives = pool.filter((g) => g.id !== currentWinner.id);
      track[winnerIdx] = alternatives[Math.floor(Math.random() * alternatives.length)];
    }

    setRouletteTrack(track);
    setRouletteWinnerIndex(winnerIdx);
    setRouletteSettled(false);
    setRouletteSpinId((prev) => prev + 1);
    setShowRouletteModal(true);
  };

  const handleCopyGameLink = (item: GameItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const targetRoute = APPS.some((a) => a.id === item.id) ? '/apps' : '/games-apps';
    const base = `${window.location.origin}${window.location.pathname}#${targetRoute}?play=${encodeURIComponent(item.id)}`;
    try {
      navigator.clipboard.writeText(base);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch {}
  };

  const handleReturnToGamesMenu = () => {
    if (gtaModalSpinning) return;
    setGtaModalSpinning(true);
    setTimeout(() => {
      setGtaFlowStep('idle');
      setGtaModalSpinning(false);
      setIsGameActive(false);
      setIsPlayerFullscreen(false);
      setActiveGameUrl('');
      setActiveGameTitle(null);
      navigate('/games-apps');
      setGtaCardPhase('spinning');
      setTimeout(() => {
        setGtaCardPhase('gone');
      }, 800);
    }, 650);
  };

  useEffect(() => {
    let timerId: ReturnType<typeof setInterval> | null = null;
    if (gtaFlowStep === 'removed_notice' && !gtaModalSpinning) {
      setGtaRedirectCountdown(12);
      timerId = setInterval(() => {
        setGtaRedirectCountdown((prev) => {
          if (prev <= 1) {
            if (timerId) clearInterval(timerId);
            handleReturnToGamesMenu();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timerId) clearInterval(timerId);
    };
  }, [gtaFlowStep, gtaModalSpinning]);

  const handleItemClick = (item: GameItem) => {
    if (item.id === 'gta-5-6' || item.title === 'GTA V|VI' || item.title === 'GTA 5/6') {
      if (gtaCardPhase !== 'visible') return;
      setGtaModalSpinning(false);
      setGtaFlowStep('removed_notice');
      setGtaRedirectCountdown(12);
      return;
    }
    void launchItem(item);
  };

  const launchItem = async (item: GameItem) => {
    const { url, title, id } = item;
    if (activeGameUrl && activeGameUrl.includes('CentralMusic.html') && !url.includes('CentralMusic.html')) {
      localStorage.setItem('aura_in_music_app', 'false');
      localStorage.removeItem('aura_current_track');
      if (currentUser) {
        await updateUserListeningState(currentUser.id, null);
      }
    }

    setActiveGameUrl(url);
    setActiveGameTitle(title);
    setMiniPlayerTitle(title);
    setIsGameActive(true);
    setIsPlayerFullscreen(false);
    setMiniPlayerActive(false);
    setHoveredItem(null);
    setPreviewVideoId(null);
    recordGameView(id);

    if (id !== 'custom-active' && id !== 'gta-5-6') {
      setRecentIds((prev) => {
        const next = [id, ...prev.filter((x) => x !== id)].slice(0, 8);
        try {
          localStorage.setItem(RECENT_GAMES_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
    }

    if (url.includes('CentralMusic.html')) {
      localStorage.setItem('aura_in_music_app', 'true');
    } else {
      localStorage.setItem('aura_in_music_app', 'false');
    }

    if (currentUser) {
      await updateUserGame(currentUser.id, title);
    }
  };

  const handleExit = async () => {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {}
    }
    setIsPlayerFullscreen(false);
    setIsStoryModeFullscreen(false);

    const exitingMusic = activeGameUrl.includes('CentralMusic.html');
    localStorage.setItem('aura_in_music_app', 'false');
    if (exitingMusic) {
      localStorage.removeItem('aura_current_track');
    }
    if (activeGameUrl.includes('Cinema.html') && miniPlayerUrl) {
      setMiniPlayerActive(true);
    }
    setIsGameActive(false);
    setActiveGameUrl('');
    setActiveGameTitle(null);

    if (location.search.includes('play=')) {
      navigate(isAppsMode ? '/apps' : '/games-apps', { replace: true });
    }

    if (currentUser) {
      await updateUserGame(currentUser.id, null);
      if (exitingMusic) {
        await updateUserListeningState(currentUser.id, null);
      }
    }
  };

  const enterFullscreen = async (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    setIsPlayerFullscreen(true);
    const el = playerContainerRef.current as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    }) | null;
    if (el) {
      try {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      } catch {
        // Fallback CSS fullscreen already activated via setIsPlayerFullscreen(true)
      }
    }
    syncIframeViewport(true);
    requestAnimationFrame(() => {
      syncIframeViewport(true);
      focusGameIframe(true);
    });
    setTimeout(() => {
      syncIframeViewport(true);
      focusGameIframe(true);
    }, 120);
  };

  const exitFullscreen = async (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {}
    }
    setIsPlayerFullscreen(false);
    syncIframeViewport(false);
    requestAnimationFrame(() => {
      syncIframeViewport(false);
      focusGameIframe(true);
    });
  };

  const getPlayersForGame = (gameTitle: string) => {
    return allUsers.filter(
      (u) =>
        u.currentGame === gameTitle &&
        u.showActivityStatus !== false &&
        u.id !== currentUser?.id
    );
  };

  const handleSuggest = async () => {
    if (!currentUser || !suggestionData.name || !suggestionData.description) return;
    setIsSubmitting(true);
    setSuggestFeedback(null);
    try {
      const suggestion: AppSuggestion = {
        id: `sugg_${Date.now()}`,
        userId: currentUser.id,
        name: suggestionData.name,
        type: suggestionData.type,
        description: suggestionData.description,
        status: 'pending',
        createdAt: Date.now(),
      };
      await submitSuggestion(suggestion);
      setSuggestionData({ name: '', type: 'game', description: '' });
      setSuggestFeedback('Thanks! Your suggestion has been sent to the admins.');
      setTimeout(() => {
        setShowSuggestModal(false);
        setSuggestFeedback(null);
      }, 1300);
    } catch (err) {
      console.error(err);
      setSuggestFeedback('Could not send right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 10-second save progress grace window if Games/Apps crashes while a game/app is actively open
  useEffect(() => {
    if (!isCrashed) {
      setCrashGraceSeconds(null);
      setCrashEnforced(false);
      return;
    }

    if (!isGameActive) {
      setCrashGraceSeconds(null);
      setCrashEnforced(true);
      return;
    }

    if (crashEnforced) return;

    setCrashGraceSeconds(10);
    const interval = setInterval(() => {
      setCrashGraceSeconds((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(interval);
          setCrashEnforced(true);
          localStorage.setItem('aura_in_music_app', 'false');
          setIsPlayerFullscreen(false);
          setIsGameActive(false);
          setActiveGameUrl('');
          setActiveGameTitle(null);
          if (currentUser) {
            updateUserGame(currentUser.id, null);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isCrashed, isGameActive, crashEnforced]);

  if (isCrashed && (!isGameActive || crashEnforced)) {
    return (
      <div className="h-full w-full bg-[#0f0f10] flex flex-col items-center justify-center p-8 text-center">
        <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center mb-6">
          <AlertCircle size={40} className="text-red-500" />
        </div>
        <h1 className="text-3xl font-black text-white mb-4 uppercase tracking-tighter">
          Games &amp; Apps has crashed
        </h1>
        <p className="text-zinc-400 max-w-xs leading-relaxed">
          We are currently experiencing a technical issue with the games and applications service.
          Please wait shortly for a fix.
        </p>
      </div>
    );
  }

  // ============================================================
  // OPENED GAME THEATER VIEW + GLASS FULLSCREEN EXIT BUTTON
  // ============================================================
  const activeLikesList = activeItem ? catalogStats.likes[activeItem.id] || [] : [];
  const activeLikedByMe = activeItem ? activeLikesList.includes(voterId) : false;
  const activeFavorited = activeItem ? favoriteIds.includes(activeItem.id) : false;
  const activeViewsCount = activeItem ? catalogStats.views[activeItem.id] || 0 : 0;
  const activePlayers = activeItem ? getPlayersForGame(activeItem.title) : [];

  const moreGamesList = useMemo(
    () =>
      (isAppsMode ? APPS : GAMES).filter((item) => {
        if (item.id === 'gta-5-6' && gtaCardPhase === 'gone') return false;
        if (sidebarSearch.trim()) {
          const q = sidebarSearch.toLowerCase();
          return (
            item.title.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q)
          );
        }
        return true;
      }),
    [isAppsMode, gtaCardPhase, sidebarSearch]
  );

  const baseList = isAppsMode ? APPS : GAMES;
  const filteredList = baseList.filter((item) => {
    if (item.id === 'gta-5-6' && gtaCardPhase === 'gone') return false;
    if (gameSearchQuery.trim()) {
      const q = gameSearchQuery.toLowerCase();
      const matchesTitle = item.title.toLowerCase().includes(q);
      const matchesCategory = item.category?.toLowerCase().includes(q);
      const matchesCreator = item.creator?.toLowerCase().includes(q);
      const matchesTag = item.tags?.some((t) => t.toLowerCase().includes(q));
      if (!matchesTitle && !matchesCategory && !matchesCreator && !matchesTag) return false;
    }
    if (isAppsMode) return true;
    if (selectedCategory === 'All') return true;
    return item.category?.toLowerCase() === selectedCategory.toLowerCase();
  });

  const activeSpotlight = spotlightItems[spotlightIndex % Math.max(1, spotlightItems.length)];
  const shelfItems = shelfTab === 'recent' ? recentItems : favoriteItems;
  const isActiveItemAnApp = Boolean(activeItem && APPS.some((a) => a.id === activeItem.id));

  return (
    <>
      <AnimatePresence mode="wait">
        {isGameActive && activeItem ? (
          isAppsMode || isActiveItemAnApp ? (
            /* CLASSIC WINDOWED APP MODAL VIEW (Restored Original Apps Modal) */
            <motion.div
              key={`app-modal-${activeItem.id}`}
              initial={isLowQuality ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={isLowQuality ? { opacity: 1 } : { opacity: 0 }}
              style={isPlayerFullscreen ? { transform: 'none' } : undefined}
              className={
                isPlayerFullscreen
                  ? 'fixed inset-0 z-[2000] bg-black'
                  : 'fixed inset-0 z-[1500] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-5'
              }
            >
              <motion.div
                ref={playerContainerRef}
                id="game-player-container"
                initial={isLowQuality || isPlayerFullscreen ? { opacity: 1 } : { scale: 0.96, opacity: 0, y: 8 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={isLowQuality ? { opacity: 1 } : { scale: 0.96, opacity: 0 }}
                style={isPlayerFullscreen ? { transform: 'none' } : undefined}
                onPointerDown={(e) => {
                  const target = e.target as HTMLElement | null;
                  if (target && (target.closest('button') || target.closest('input') || target.closest('a'))) return;
                  requestAnimationFrame(() => focusGameIframe(true));
                }}
                className={
                  isPlayerFullscreen
                    ? 'fixed inset-0 z-[2000] w-screen h-screen bg-black flex flex-col overscroll-contain'
                    : 'w-full max-w-[1360px] h-[90vh] rounded-3xl bg-[#121216] border border-white/15 shadow-2xl overflow-hidden flex flex-col overscroll-contain'
                }
              >
                <AnimatePresence>
                  {isPlayerFullscreen && (
                    <motion.button
                      key="glass-fullscreen-exit"
                      type="button"
                      onClick={exitFullscreen}
                      initial={{ opacity: 0, scale: 0.72, y: -14, filter: 'blur(12px)' }}
                      animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, scale: 0.84, y: -10, filter: 'blur(8px)' }}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.94 }}
                      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      className="glass-exit-btn fixed top-4 right-4 z-[2050] px-4 py-2 rounded-xl text-white font-black text-xs uppercase tracking-widest flex items-center gap-2 cursor-pointer select-none"
                    >
                      <Square size={13} fill="currentColor" className="text-red-100 drop-shadow" />
                      <span className="drop-shadow-sm">Exit</span>
                    </motion.button>
                  )}
                </AnimatePresence>

                {/* Original App Window Modal Top Bar */}
                {!isPlayerFullscreen && (
                  <div className="px-4 sm:px-5 py-3 bg-[#18181d] border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={activeItem.icon || getFallbackCover(activeItem)}
                        alt={activeItem.title}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-xl bg-zinc-900 object-cover border border-white/10 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
                            {activeItem.title}
                          </h2>
                          {activePlayers.length > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold shrink-0">
                              {activePlayers.length} active
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {activeItem.creator || 'GalaxyTok Apps'} · {activeItem.category}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 ml-auto">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          toggleFavoriteGame(activeItem.id);
                          focusGameIframe(true);
                        }}
                        title={activeFavorited ? 'Remove Favorite' : 'Save Favorite'}
                        className={`p-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                          activeFavorited
                            ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                            : 'bg-[#202026] hover:bg-[#2a2a32] border-white/10 text-zinc-300'
                        }`}
                      >
                        <Star size={14} className={activeFavorited ? 'fill-amber-400 text-amber-400' : ''} />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          toggleLikeGame(activeItem.id);
                          focusGameIframe(true);
                        }}
                        title="Like app"
                        className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                          activeLikedByMe
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                            : 'bg-[#202026] hover:bg-[#2a2a32] border-white/10 text-zinc-300'
                        }`}
                      >
                        <Heart size={14} className={activeLikedByMe ? 'fill-rose-500 text-rose-500' : ''} />
                        <span>{formatCompactCount(activeLikesList.length)}</span>
                      </button>

                      <div className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#202026] border border-white/10">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.currentTarget.blur();
                            setIsPlayerMuted((m) => !m);
                            focusGameIframe(true);
                          }}
                          aria-label={isPlayerMuted ? 'Unmute app audio' : 'Mute app audio'}
                          className="text-zinc-300 hover:text-white cursor-pointer"
                        >
                          {isPlayerMuted || playerVolume === 0 ? (
                            <VolumeX size={15} className="text-red-400" />
                          ) : (
                            <Volume2 size={15} />
                          )}
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={isPlayerMuted ? 0 : playerVolume}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setPlayerVolume(val);
                            if (val > 0 && isPlayerMuted) setIsPlayerMuted(false);
                            if (val === 0) setIsPlayerMuted(true);
                          }}
                          onPointerUp={(e) => {
                            e.currentTarget.blur();
                            focusGameIframe(true);
                          }}
                          aria-label="App volume"
                          className="w-20 accent-white cursor-pointer h-1.5 bg-zinc-700 rounded-lg"
                        />
                      </div>

                      <a
                        href={activeItem.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open in new tab"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#202026] hover:bg-[#2a2a32] border border-white/10 text-xs font-bold text-zinc-200 transition-colors"
                      >
                        <ExternalLink size={14} />
                        <span className="hidden md:inline">Open Tab</span>
                      </a>

                      <button
                        type="button"
                        onClick={enterFullscreen}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-zinc-200 text-black font-bold text-xs transition-colors cursor-pointer"
                      >
                        <Maximize2 size={14} />
                        <span className="hidden sm:inline">Fullscreen</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleExit}
                        aria-label="Close app modal"
                        className="p-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 hover:text-white transition-colors cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                )}

                <div
                  id="game-viewport-wrapper"
                  className="flex-1 w-full h-full bg-black relative overscroll-contain"
                >
                  {activeGameUrl ? (
                    <iframe
                      ref={iframeRef}
                      id="game-iframe"
                      src={activeGameUrl}
                      tabIndex={0}
                      onLoad={() => {
                        applyVolumeToIframe(iframeRef.current, playerVolume, isPlayerMuted);
                        attachSameOriginIframeObserver();
                        syncIframeViewport(isPlayerFullscreen);
                        focusGameIframe();
                        if (activeGameUrl.includes('CentralMusic.html')) {
                          try {
                            const raw = localStorage.getItem('aura_listen_along_target');
                            if (raw) {
                              const target = JSON.parse(raw);
                              if (
                                iframeRef.current?.contentWindow &&
                                target &&
                                (!target.syncedAt || Date.now() - target.syncedAt < 180000)
                              ) {
                                iframeRef.current.contentWindow.postMessage(
                                  { type: 'CENTRALMUSIC_SYNC', payload: target },
                                  '*'
                                );
                              }
                            }
                          } catch {}
                        }
                      }}
                      className="w-full h-full border-none block overscroll-contain"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; gamepad; fullscreen"
                      allowFullScreen
                      title={activeItem.title}
                    />
                  ) : null}

                  {isCrashed && crashGraceSeconds !== null && !crashEnforced && (
                    <div
                      style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }}
                      className="absolute inset-0 z-[1900] pointer-events-none flex flex-col items-center justify-start pt-12 px-4"
                    >
                      <div className="bg-black/85 border border-red-500/60 text-white rounded-2xl px-6 py-4 shadow-2xl max-w-lg w-full text-center">
                        <div className="flex items-center justify-center gap-2 text-amber-400 font-black text-xs uppercase tracking-widest mb-1.5">
                          <AlertTriangle size={16} />
                          <span>Service Interrupting in {crashGraceSeconds}s</span>
                        </div>
                        <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
                          Save your Progress, Something went wrong.
                        </h2>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            </motion.div>
          ) : (
          <motion.div
            key={`theater-${activeItem.id}`}
            ref={theaterScrollRef}
            initial={isLowQuality || isStoryModeFullscreen || isPlayerFullscreen ? { opacity: 1 } : { opacity: 0, scale: 0.97, y: 10 }}
            animate={isPlayerFullscreen ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isLowQuality || isStoryModeFullscreen ? { opacity: 1 } : { opacity: 0, scale: 0.98 }}
            transition={isLowQuality || isStoryModeFullscreen ? { duration: 0 } : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            style={isPlayerFullscreen ? { transform: 'none' } : undefined}
            className={`w-full h-full ${isStoryModeFullscreen ? 'bg-black' : 'bg-[#0f0f10] text-zinc-100 overscroll-contain'} relative ${
              isPlayerFullscreen ? 'overflow-hidden' : 'overflow-y-auto'
            }`}
          >
            {/* Theater Ambient Lighting Backdrop (UI #2) */}
            {ambientGlow && !isLowQuality && !isPlayerFullscreen && (
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-x-0 top-0 h-[78vh] overflow-hidden opacity-30 transition-opacity duration-700"
              >
                <img
                  src={activeItem.icon || getFallbackCover(activeItem)}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover scale-110 blur-[80px] saturate-150"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-[#0f0f10]/20 via-[#0f0f10]/65 to-[#0f0f10]" />
              </div>
            )}

            <div className={isPlayerFullscreen ? 'w-full h-full relative' : 'max-w-[1600px] mx-auto px-4 sm:px-6 py-4 sm:py-5 flex flex-col gap-4 min-h-full relative z-10'}>
              {/* Top Compact Theater Navigation */}
              {!isPlayerFullscreen && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={handleExit}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#18181b]/90 hover:bg-[#222226] border border-white/10 text-zinc-200 text-xs font-bold tracking-wide transition-colors cursor-pointer shrink-0"
                    >
                      <ArrowLeft size={15} />
                      <span>Back to Games</span>
                    </button>
                    <div className="min-w-0">
                      <h1 className="text-base sm:text-lg font-extrabold text-white tracking-tight truncate">
                        {activeItem.title}
                      </h1>
                      <p className="text-xs text-zinc-400 truncate">
                        {activeItem.creator || 'GalaxyTok Arcade'} · {activeItem.category}
                        {activePlayers.length > 0 ? ` · ${activePlayers.length} online` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {!isLowQuality && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          setAmbientGlow((prev) => !prev);
                          focusGameIframe(true);
                        }}
                        title="Toggle Theater Ambient Glow"
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                          ambientGlow
                            ? 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                            : 'bg-[#18181b] hover:bg-[#222226] border-white/10 text-zinc-400'
                        }`}
                      >
                        <Sun size={14} />
                        <span className="hidden sm:inline">Ambient</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        handleCopyGameLink(activeItem);
                        focusGameIframe(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18181b] hover:bg-[#222226] border border-white/10 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer"
                    >
                      {copiedId === activeItem.id ? (
                        <>
                          <Check size={14} className="text-emerald-400" />
                          <span>Link Copied</span>
                        </>
                      ) : (
                        <>
                          <Share2 size={14} />
                          <span>Share</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* 2-Column Theater Layout matching "GalaxyTok New UI" */}
              <div className={isPlayerFullscreen ? 'w-full h-full' : 'flex flex-col xl:flex-row gap-5 items-start'}>
                {/* LEFT / MAIN STAGE: Game Frame + Bottom Bar (Likes, Volume, Fullscreen) + Description */}
                <div className={isPlayerFullscreen ? 'w-full h-full' : 'flex-1 min-w-0 w-full flex flex-col gap-4'}>
                  <div
                    ref={playerContainerRef}
                    id="game-player-container"
                    onPointerDown={(e) => {
                      const target = e.target as HTMLElement | null;
                      if (target && (target.closest('button') || target.closest('input'))) return;
                      requestAnimationFrame(() => focusGameIframe(true));
                    }}
                    className={
                      isPlayerFullscreen
                        ? 'fixed inset-0 z-[2000] bg-black flex flex-col w-screen h-screen overscroll-contain'
                        : 'w-full rounded-2xl bg-[#141416] border border-white/10 overflow-hidden shadow-2xl flex flex-col overscroll-contain'
                    }
                  >
                {/* Frosted Red Glass Exit Button (appears in Fullscreen with smooth glassy animation) */}
                <AnimatePresence>
                  {isPlayerFullscreen && (
                    <motion.button
                      key="glass-fullscreen-exit"
                      type="button"
                      onClick={exitFullscreen}
                      initial={{ opacity: 0, scale: 0.72, y: -14, filter: 'blur(12px)' }}
                      animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, scale: 0.84, y: -10, filter: 'blur(8px)' }}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.94 }}
                      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      className="glass-exit-btn fixed top-4 right-4 z-[2050] px-4 py-2 rounded-xl text-white font-black text-xs uppercase tracking-widest flex items-center gap-2 cursor-pointer select-none"
                    >
                      <Square size={13} fill="currentColor" className="text-red-100 drop-shadow" />
                      <span className="drop-shadow-sm">Exit</span>
                    </motion.button>
                  )}
                </AnimatePresence>

                {/* Embedded Game / App Viewport ("Game here") */}
                <div
                  id="game-viewport-wrapper"
                  className={
                    isPlayerFullscreen
                      ? 'flex-1 w-full h-full bg-black relative overscroll-contain'
                      : 'w-full aspect-video min-h-[340px] sm:min-h-[440px] lg:max-h-[68vh] bg-black relative overscroll-contain'
                  }
                >
                  {activeGameUrl ? (
                    <iframe
                      ref={iframeRef}
                      id="game-iframe"
                      src={activeGameUrl}
                      tabIndex={0}
                      onLoad={() => {
                        applyVolumeToIframe(iframeRef.current, playerVolume, isPlayerMuted);
                        attachSameOriginIframeObserver();
                        syncIframeViewport(isPlayerFullscreen);
                        focusGameIframe();
                        if (activeGameUrl.includes('CentralMusic.html')) {
                          try {
                            const raw = localStorage.getItem('aura_listen_along_target');
                            if (raw) {
                              const target = JSON.parse(raw);
                              if (
                                iframeRef.current?.contentWindow &&
                                target &&
                                (!target.syncedAt || Date.now() - target.syncedAt < 180000)
                              ) {
                                iframeRef.current.contentWindow.postMessage(
                                  { type: 'CENTRALMUSIC_SYNC', payload: target },
                                  '*'
                                );
                              }
                            }
                          } catch {}
                        }
                      }}
                      className="w-full h-full border-none block overscroll-contain"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; gamepad; fullscreen"
                      allowFullScreen
                      title={activeItem.title}
                    />
                  ) : null}

                  {/* 10s Grace Period Translucent Black Screen */}
                  {isCrashed && crashGraceSeconds !== null && !crashEnforced && (
                    <div
                      style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }}
                      className="absolute inset-0 z-[1900] pointer-events-none flex flex-col items-center justify-start pt-12 px-4"
                    >
                      <div className="bg-black/85 border border-red-500/60 text-white rounded-2xl px-6 py-4 shadow-2xl max-w-lg w-full text-center">
                        <div className="flex items-center justify-center gap-2 text-amber-400 font-black text-xs uppercase tracking-widest mb-1.5">
                          <AlertTriangle size={16} />
                          <span>Service Interrupting in {crashGraceSeconds}s</span>
                        </div>
                        <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
                          Save your Game/App Progress, Something went wrong.
                        </h2>
                        <p className="text-xs text-zinc-300 mt-1">
                          You can continue using {activeGameTitle || 'the game/app'} right now to save
                          your progress before closing.
                        </p>
                        <div className="mt-3 w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-red-500 transition-all duration-1000 ease-linear"
                            style={{ width: `${(crashGraceSeconds / 10) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Player Bar: Likes + Favorite (left) · Volume & Fullscreen (right) */}
                {!isPlayerFullscreen && (
                  <div className="px-4 sm:px-5 py-3 bg-[#18181b] border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      {/* Likes */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          toggleLikeGame(activeItem.id);
                          focusGameIframe(true);
                        }}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                          activeLikedByMe
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                            : 'bg-[#202024] hover:bg-[#27272c] border-white/10 text-zinc-200'
                        }`}
                      >
                        <Heart
                          size={15}
                          className={activeLikedByMe ? 'fill-rose-500 text-rose-500' : 'text-zinc-300'}
                        />
                        <span>Likes</span>
                        <span className="text-zinc-400 font-semibold">
                          {formatCompactCount(activeLikesList.length)}
                        </span>
                      </button>

                      {/* Favorite Star */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          toggleFavoriteGame(activeItem.id);
                          focusGameIframe(true);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                          activeFavorited
                            ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                            : 'bg-[#202024] hover:bg-[#27272c] border-white/10 text-zinc-200'
                        }`}
                      >
                        <Star
                          size={14}
                          className={activeFavorited ? 'fill-amber-400 text-amber-400' : 'text-zinc-300'}
                        />
                        <span>{activeFavorited ? 'Saved' : 'Favorite'}</span>
                      </button>
                    </div>

                    {/* Volume + Fullscreen */}
                    <div className="flex items-center gap-4 sm:gap-5 ml-auto">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.currentTarget.blur();
                            setIsPlayerMuted((m) => !m);
                            focusGameIframe(true);
                          }}
                          aria-label={isPlayerMuted ? 'Unmute game audio' : 'Mute game audio'}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-300 hover:text-white transition-colors cursor-pointer"
                        >
                          {isPlayerMuted || playerVolume === 0 ? (
                            <VolumeX size={17} className="text-red-400" />
                          ) : (
                            <Volume2 size={17} />
                          )}
                        </button>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-zinc-400 hidden sm:inline">
                            Volume
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={isPlayerMuted ? 0 : playerVolume}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setPlayerVolume(val);
                              if (val > 0 && isPlayerMuted) setIsPlayerMuted(false);
                              if (val === 0) setIsPlayerMuted(true);
                            }}
                            onPointerUp={(e) => {
                              e.currentTarget.blur();
                              focusGameIframe(true);
                            }}
                            onMouseUp={(e) => {
                              e.currentTarget.blur();
                              focusGameIframe(true);
                            }}
                            onTouchEnd={(e) => {
                              e.currentTarget.blur();
                              focusGameIframe(true);
                            }}
                            aria-label="Game volume"
                            className="w-20 sm:w-28 accent-white cursor-pointer h-1.5 bg-zinc-700 rounded-lg"
                          />
                          <span className="text-[11px] font-mono text-zinc-400 w-8 text-right">
                            {isPlayerMuted ? '0%' : `${Math.round(playerVolume * 100)}%`}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={enterFullscreen}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 font-bold text-xs tracking-wide transition-all active:scale-95 cursor-pointer shadow-sm"
                      >
                        <Maximize2 size={14} />
                        <span>Fullscreen</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Description Card directly below the Game Frame */}
              {!isPlayerFullscreen && (
                <div className="rounded-2xl bg-[#141416] border border-white/10 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4 mb-3">
                    <div>
                      <h2 className="text-base font-bold text-white tracking-tight">Description</h2>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {activeItem.creator || 'GalaxyTok Arcade'} · {activeItem.category}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-zinc-400 font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <Eye size={14} className="text-zinc-500" />
                        {formatCompactCount(activeViewsCount)} plays
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Heart size={14} className="text-zinc-500" />
                        {formatCompactCount(activeLikesList.length)} likes
                      </span>
                      {activePlayers.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 text-emerald-400">
                          <span className="w-2 h-2 rounded-full bg-emerald-400" />
                          {activePlayers.length} online
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-sm text-zinc-300 leading-relaxed">{activeItem.description}</p>

                  {activeItem.tags?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-white/[0.07]">
                      {activeItem.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-xs font-medium text-zinc-400 bg-[#1c1c20] border border-white/[0.06] px-2.5 py-1 rounded-md"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {activePlayers.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-white/[0.07] flex items-center gap-3">
                      <div className="flex -space-x-2">
                        {activePlayers.slice(0, 5).map((p) => (
                          <img
                            key={p.id}
                            src={p.avatarUrl || undefined}
                            alt={p.username}
                            className="w-6 h-6 rounded-full bg-zinc-800 border-2 border-[#141416] object-cover"
                          />
                        ))}
                      </div>
                      <p className="text-xs text-zinc-400">
                        <span className="text-zinc-200 font-semibold">{activePlayers[0].username}</span>
                        {activePlayers.length > 1
                          ? ` and ${activePlayers.length - 1} more playing now`
                          : ' is playing right now'}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT SIDEBAR: More Games (scrollable stack of 16:9 preview cards) */}
            {!isPlayerFullscreen && (
              <aside className="w-full xl:w-[340px] 2xl:w-[368px] shrink-0 rounded-2xl bg-[#141416] border border-white/10 p-4 flex flex-col gap-3 xl:max-h-[calc(100vh-110px)]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-white tracking-tight">More Games</h2>
                  <span className="text-xs text-zinc-500 font-medium">{moreGamesList.length} titles</span>
                </div>

                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={sidebarSearch}
                    onChange={(e) => setSidebarSearch(e.target.value)}
                    placeholder="Filter games..."
                    className="w-full bg-[#1c1c20] border border-white/10 rounded-xl pl-8 pr-7 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-white/25 select-text cursor-text"
                  />
                  {sidebarSearch && (
                    <button
                      type="button"
                      onClick={() => setSidebarSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div className="flex flex-col gap-3 overflow-y-auto pr-1 flex-1">
                  {moreGamesList.map((item) => {
                    const isCurrent = item.id === activeItem.id;
                    const onlineCount = getPlayersForGame(item.title).length;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (!isCurrent) handleItemClick(item);
                        }}
                        className={`group text-left rounded-xl overflow-hidden border transition-all shrink-0 cursor-pointer ${
                          isCurrent
                            ? 'bg-[#202026] border-white/30 ring-1 ring-white/20'
                            : 'bg-[#18181b] hover:bg-[#1f1f24] border-white/[0.07] hover:border-white/20'
                        }`}
                      >
                        <div className="relative aspect-video w-full bg-zinc-900 overflow-hidden">
                          <img
                            src={item.icon || getFallbackCover(item)}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const fallback = getFallbackCover(item);
                              if (e.currentTarget.src !== fallback) {
                                e.currentTarget.src = fallback;
                              }
                            }}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                          {isCurrent && (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-white text-black text-[10px] font-bold tracking-wide">
                              Playing
                            </span>
                          )}
                          {!isCurrent && onlineCount > 0 && (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-md text-emerald-300 text-[10px] font-semibold flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                              {onlineCount} online
                            </span>
                          )}
                          <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate drop-shadow">
                                {item.title}
                              </p>
                              <p className="text-[10px] text-zinc-300 truncate">{item.category}</p>
                            </div>
                            {!isCurrent && (
                              <span className="w-7 h-7 rounded-full bg-white/90 text-black flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                <Play size={12} fill="currentColor" className="ml-0.5" />
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </aside>
            )}
          </div>
        </div>
          </motion.div>
          )
        ) : (
      <motion.div
        key={`catalog-${initialMode}`}
        id={isAppsMode ? 'apps-page' : 'games-page'}
        initial={isLowQuality ? { opacity: 1 } : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={isLowQuality ? { opacity: 1 } : { opacity: 0, scale: 0.985 }}
        transition={isLowQuality ? { duration: 0 } : { duration: 0.2 }}
        className="w-full h-full bg-[#0f0f10] text-zinc-100 overflow-y-auto relative"
      >
        <div
          ref={gridTopRef}
          className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-24"
        >
          {/* Sleek Dark Header + Centered Search + Controls */}
          <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-white/[0.08]">
            <div className="flex items-center justify-between lg:justify-start gap-3">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex items-center gap-2.5">
                  {isAppsMode ? (
                    <>
                      <LayoutGrid size={26} className="text-cyan-400" />
                      <span>Apps Hub</span>
                    </>
                  ) : (
                    <span>The Playground</span>
                  )}
                </h1>
                <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                  {isAppsMode
                    ? 'Open music, movies, 3D creative studios, and social web apps inside instant modals'
                    : 'Explore instant games · Hover any card for gameplay & trailer preview'}
                </p>
              </div>
            </div>

            {/* Centered Search */}
            <div className="relative flex-1 w-full lg:max-w-md">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none"
              />
              <input
                type="text"
                value={gameSearchQuery}
                onChange={(e) => setGameSearchQuery(e.target.value)}
                placeholder={isAppsMode ? 'Search apps, tools, or creators...' : 'Search games, genres, or creators...'}
                className="w-full bg-[#18181b] border border-white/10 rounded-xl pl-10 pr-9 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-white/30 transition-colors select-text cursor-text"
              />
              {gameSearchQuery && (
                <button
                  type="button"
                  onClick={() => setGameSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white p-0.5"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Right Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              {!isAppsMode && (
                <button
                  type="button"
                  onClick={openMysteryRoulette}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/35 text-indigo-200 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Dices size={14} className="text-indigo-300" />
                  <span>Mystery Pick</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSuggestionData((prev) => ({ ...prev, type: isAppsMode ? 'app' : 'game' }));
                  setShowSuggestModal(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18181b] hover:bg-[#222227] border border-white/10 text-amber-300 text-xs font-bold transition-colors cursor-pointer"
              >
                <Lightbulb size={14} />
                <span>Suggest {isAppsMode ? 'App' : 'Game'}</span>
              </button>

              <Link
                to={isAppsMode ? '/games-apps' : '/apps'}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18181b] hover:bg-[#222227] border border-white/10 text-zinc-200 hover:text-white text-xs font-bold transition-colors"
              >
                {isAppsMode ? <Gamepad2 size={14} className="text-purple-400" /> : <LayoutGrid size={14} className="text-cyan-400" />}
                <span>{isAppsMode ? 'Games' : 'Apps'}</span>
              </Link>

              <Link
                to="/dmca"
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18181b] hover:bg-[#222227] border border-white/10 text-zinc-300 hover:text-white text-xs font-bold transition-colors"
              >
                <Scale size={14} className="text-pink-400" />
                <span>DMCA</span>
              </Link>
            </div>
          </header>

          {/* Clean Genre Filter Strip with Magnetic Sliding Pill (Anim #3) */}
          {!isAppsMode && (
            <div className="flex items-center gap-2 py-4 overflow-x-auto hide-scrollbar">
              {CATEGORY_LIST.map((cat) => {
                const isActive = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`relative px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors border cursor-pointer ${
                      isActive
                        ? 'text-black border-white'
                        : 'bg-[#161619] text-zinc-400 border-white/[0.08] hover:text-white hover:border-white/20'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId={isLowQuality ? undefined : 'playground-cat-pill'}
                        transition={isLowQuality ? { duration: 0 } : { type: 'spring', stiffness: 450, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-white"
                      />
                    )}
                    <span className="relative z-10">{cat}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* UI #1: Dynamic Hero Spotlight Banner for New Drops */}
          {!isAppsMode &&
            selectedCategory === 'All' &&
            !gameSearchQuery.trim() &&
            activeSpotlight && (
              <section
                onMouseEnter={() => setSpotlightPaused(true)}
                onMouseLeave={() => setSpotlightPaused(false)}
                className="mb-7 rounded-2xl border border-amber-400/30 bg-[#141417] overflow-hidden relative shadow-2xl"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[260px] lg:min-h-[300px]">
                  <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between relative z-10 bg-gradient-to-r from-[#141417] via-[#141417] to-[#141417]/80">
                    <div>
                      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-amber-300 mb-2">
                        <Sparkles size={13} />
                        <span>New Drop Spotlight · {activeSpotlight.category}</span>
                      </div>
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={activeSpotlight.id}
                          initial={isLowQuality ? { opacity: 1 } : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={isLowQuality ? { opacity: 1 } : { opacity: 0, y: -6 }}
                          transition={isLowQuality ? { duration: 0 } : { duration: 0.22 }}
                        >
                          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                            {activeSpotlight.title}
                          </h2>
                          <p className="text-sm text-zinc-300 mt-2 line-clamp-2 leading-relaxed max-w-xl">
                            {activeSpotlight.description}
                          </p>
                          <p className="text-xs text-zinc-400 mt-2">
                            {activeSpotlight.creator || 'GalaxyTok Arcade'} ·{' '}
                            {formatCompactCount(catalogStats.views[activeSpotlight.id] || 0)} plays
                          </p>
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 mt-6">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleItemClick(activeSpotlight)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-extrabold tracking-wide cursor-pointer transition-colors"
                        >
                          <Play size={14} fill="currentColor" />
                          <span>Play Now</span>
                        </button>
                        <button
                          type="button"
                          onClick={openMysteryRoulette}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white text-xs font-bold cursor-pointer transition-colors"
                        >
                          <Dices size={14} />
                          <span>Surprise Me</span>
                        </button>
                      </div>

                      {/* Slide Controls */}
                      {spotlightItems.length > 1 && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setSpotlightIndex(
                                (prev) => (prev - 1 + spotlightItems.length) % spotlightItems.length
                              )
                            }
                            aria-label="Previous spotlight"
                            className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
                          >
                            <ChevronLeft size={16} />
                          </button>
                          <div className="flex items-center gap-1.5 px-1">
                            {spotlightItems.map((sItem, sIdx) => (
                              <button
                                key={sItem.id}
                                type="button"
                                aria-label={`Spotlight ${sItem.title}`}
                                onClick={() => setSpotlightIndex(sIdx)}
                                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                  sIdx === spotlightIndex % spotlightItems.length
                                    ? 'w-5 bg-amber-300'
                                    : 'w-1.5 bg-zinc-600 hover:bg-zinc-400'
                                }`}
                              />
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setSpotlightIndex((prev) => (prev + 1) % spotlightItems.length)
                            }
                            aria-label="Next spotlight"
                            className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
                          >
                            <ChevronRight size={16} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Spotlight Visual Artwork */}
                  <div className="lg:col-span-6 relative min-h-[190px] lg:min-h-full bg-zinc-900 overflow-hidden">
                    <img
                      src={activeSpotlight.icon || getFallbackCover(activeSpotlight)}
                      alt={activeSpotlight.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const fallback = getFallbackCover(activeSpotlight);
                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                      }}
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#141417] via-[#141417]/20 to-transparent pointer-events-none hidden lg:block" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#141417] via-transparent to-transparent pointer-events-none lg:hidden" />
                  </div>
                </div>
              </section>
            )}

          {/* Feature #1: Continue Playing & Favorites Shelf */}
          {!gameSearchQuery.trim() && (recentItems.length > 0 || favoriteItems.length > 0) && (
            <section className="mb-7 rounded-2xl bg-[#141417] border border-white/[0.08] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
                <div className="flex items-center gap-1 bg-[#1b1b20] p-1 rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => setShelfTab('recent')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      shelfTab === 'recent'
                        ? 'bg-white text-black'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Clock size={13} />
                    <span>Continue Playing</span>
                    <span className="opacity-65">({recentItems.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShelfTab('favorites')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      shelfTab === 'favorites'
                        ? 'bg-white text-black'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Star
                      size={13}
                      className={shelfTab === 'favorites' ? 'fill-amber-500 text-amber-500' : ''}
                    />
                    <span>Favorites</span>
                    <span className="opacity-65">({favoriteItems.length})</span>
                  </button>
                </div>

                {shelfTab === 'recent' && recentItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecentIds([]);
                      try {
                        localStorage.removeItem(RECENT_GAMES_KEY);
                      } catch {}
                    }}
                    className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-300 cursor-pointer"
                  >
                    Clear Recent
                  </button>
                )}
              </div>

              {shelfItems.length === 0 ? (
                <p className="text-xs text-zinc-400 py-3">
                  {shelfTab === 'favorites'
                    ? 'Star any game or app to pin it to your Favorites shelf.'
                    : 'Launch any game or app to resume quickly from here.'}
                </p>
              ) : (
                <div className="flex gap-3 overflow-x-auto pb-1 hide-scrollbar">
                  {shelfItems.map((sItem) => {
                    const isFav = favoriteIds.includes(sItem.id);
                    return (
                      <div
                        key={`shelf-${sItem.id}`}
                        onClick={() => handleItemClick(sItem)}
                        className="group w-52 sm:w-56 shrink-0 rounded-xl bg-[#19191e] hover:bg-[#212128] border border-white/[0.08] hover:border-white/25 overflow-hidden cursor-pointer transition-colors"
                      >
                        <div className="relative aspect-video w-full bg-zinc-900 overflow-hidden">
                          <img
                            src={sItem.icon || getFallbackCover(sItem)}
                            alt={sItem.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const fallback = getFallbackCover(sItem);
                              if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                            }}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                          <button
                            type="button"
                            onClick={(e) => toggleFavoriteGame(sItem.id, e)}
                            title={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
                            className={`absolute top-2 right-2 w-7 h-7 rounded-lg backdrop-blur-md border flex items-center justify-center cursor-pointer transition-colors ${
                              isFav
                                ? 'bg-amber-400/85 border-amber-200 text-zinc-950'
                                : 'bg-black/65 border-white/15 text-zinc-300 hover:text-white'
                            }`}
                          >
                            <Star size={12} className={isFav ? 'fill-zinc-950' : ''} />
                          </button>
                          <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate">{sItem.title}</p>
                              <p className="text-[10px] text-zinc-300 truncate">{sItem.category}</p>
                            </div>
                            <span className="w-6 h-6 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                              <Play size={11} fill="currentColor" className="ml-0.5" />
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Showcase Grid: Original Iconic App Modals/Cards on /apps vs 16:9 Games Grid on /games-apps */}
          {filteredList.length === 0 ? (
            <div className="py-20 text-center rounded-2xl border border-white/[0.07] bg-[#141416] mt-4">
              {isAppsMode ? (
                <LayoutGrid size={36} className="mx-auto text-zinc-600 mb-3" />
              ) : (
                <Gamepad2 size={36} className="mx-auto text-zinc-600 mb-3" />
              )}
              <h2 className="text-base font-bold text-white">No matching titles found</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Try clearing your search or choosing another filter above.
              </p>
              <button
                type="button"
                onClick={() => {
                  setGameSearchQuery('');
                  setSelectedCategory('All');
                }}
                className="mt-4 px-4 py-2 rounded-xl bg-white text-black text-xs font-bold cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : isAppsMode ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mt-6">
              {filteredList.map((item) => {
                const players = getPlayersForGame(item.title);
                const likesList = catalogStats.likes[item.id] || [];
                const likedByMe = likesList.includes(voterId);
                const viewCount = catalogStats.views[item.id] || 0;
                const accent = getAppAccentClasses(item.color);

                return (
                  <motion.div
                    key={item.id}
                    whileHover={isLowQuality ? undefined : { y: -4 }}
                    onClick={() => handleItemClick(item)}
                    className={`group relative cursor-pointer rounded-3xl bg-[#15151a] border ${accent.border} p-6 flex flex-col justify-between overflow-hidden shadow-xl transition-all duration-300`}
                  >
                    <div className={`pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b ${accent.glow}`} />

                    <div className="relative z-10">
                      {/* Top Icon & Quick Actions */}
                      <div className="flex items-start justify-between gap-4 mb-5">
                        <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-white/15 overflow-hidden shadow-lg shrink-0 flex items-center justify-center">
                          <img
                            src={item.icon || getFallbackCover(item)}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const fallback = getFallbackCover(item);
                              if (e.currentTarget.src !== fallback) {
                                e.currentTarget.src = fallback;
                              }
                            }}
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => toggleFavoriteGame(item.id, e)}
                            title={favoriteIds.includes(item.id) ? 'Remove Favorite' : 'Save Favorite'}
                            className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                              favoriteIds.includes(item.id)
                                ? 'bg-amber-400/90 border-amber-200 text-zinc-950'
                                : 'bg-black/40 hover:bg-black/70 border-white/10 text-zinc-300'
                            }`}
                          >
                            <Star size={14} className={favoriteIds.includes(item.id) ? 'fill-zinc-950' : ''} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => toggleLikeGame(item.id, e)}
                            title={likedByMe ? 'Unlike' : 'Like'}
                            className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                              likedByMe
                                ? 'bg-rose-500/80 border-rose-300/60 text-white'
                                : 'bg-black/40 hover:bg-black/70 border-white/10 text-zinc-300'
                            }`}
                          >
                            <Heart size={14} className={likedByMe ? 'fill-white' : ''} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleCopyGameLink(item, e)}
                            title="Copy app link"
                            className="w-8 h-8 rounded-xl bg-black/40 hover:bg-black/70 border border-white/10 text-zinc-300 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            {copiedId === item.id ? (
                              <Check size={14} className="text-emerald-400" />
                            ) : (
                              <Copy size={14} />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Badges & Title */}
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${accent.badge}`}>
                          {item.category}
                        </span>
                        {item.badge && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-400 text-zinc-950 font-black text-[10px] uppercase tracking-wider flex items-center gap-1">
                            <Sparkles size={10} />
                            {item.badge}
                          </span>
                        )}
                        {players.length > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            {players.length} active
                          </span>
                        )}
                      </div>

                      <h3 className="text-xl font-black text-white tracking-tight">{item.title}</h3>
                      <p className="text-xs text-zinc-400 font-medium mt-0.5">
                        {item.creator || 'GalaxyTok Apps'}
                      </p>

                      <p className="text-sm text-zinc-300 leading-relaxed mt-3 line-clamp-3">
                        {item.description}
                      </p>

                      {item.tags?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-4">
                          {item.tags.slice(0, 4).map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] font-semibold text-zinc-400 bg-white/[0.05] border border-white/[0.06] px-2 py-0.5 rounded-md"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Card Footer: Stats + Open App Modal CTA */}
                    <div className="relative z-10 mt-6 pt-4 border-t border-white/[0.08] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 text-xs text-zinc-400">
                        <span className="inline-flex items-center gap-1">
                          <Eye size={13} className="text-zinc-500" />
                          {formatCompactCount(viewCount)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Heart size={13} className={likedByMe ? 'fill-rose-400 text-rose-400' : 'text-zinc-500'} />
                          {formatCompactCount(likesList.length)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleItemClick(item);
                        }}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-extrabold text-xs tracking-wide shadow-md transition-transform active:scale-95 cursor-pointer ${accent.button}`}
                      >
                        <Play size={12} fill="currentColor" />
                        <span>Open App</span>
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-2 items-start">
              {filteredList.map((item) => {
                const players = getPlayersForGame(item.title);
                const isGtaSpinningOut = item.id === 'gta-5-6' && gtaCardPhase === 'spinning';
                const isHovered = hoveredItem === item.id;
                const isPreviewReady = previewVideoId === item.id;
                const likesList = catalogStats.likes[item.id] || [];
                const likedByMe = likesList.includes(voterId);
                const viewCount = catalogStats.views[item.id] || 0;
                const descExpanded = Boolean(expandedDescIds[item.id]);

                return (
                  <motion.div
                    key={item.id}
                    layout={false}
                    animate={
                      isGtaSpinningOut
                        ? { rotate: 720, scale: 0, opacity: 0 }
                        : { rotate: 0, scale: 1, opacity: 1 }
                    }
                    transition={isGtaSpinningOut ? { duration: 0.75, ease: 'easeInOut' } : undefined}
                    onMouseEnter={() => setHoveredItem(item.id)}
                    onMouseLeave={() =>
                      setHoveredItem((prev) => (prev === item.id ? null : prev))
                    }
                    onClick={() => handleItemClick(item)}
                    className={`group cursor-pointer rounded-2xl bg-[#161619] border transition-all duration-300 overflow-hidden ${
                      isGtaSpinningOut ? 'pointer-events-none' : ''
                    } ${
                      item.frameColor === 'yellow' || item.isNew
                        ? 'border-amber-400/50 hover:border-amber-300/80 shadow-[0_0_0_1px_rgba(251,191,36,0.18)]'
                        : 'border-white/[0.08] hover:border-white/25 hover:bg-[#1b1b1f]'
                    } hover:shadow-2xl hover:shadow-black/60`}
                  >
                    {/* 16:9 Cover + Hover YouTube Gameplay/Trailer Preview */}
                    <div className="relative aspect-video w-full bg-zinc-900 overflow-hidden">
                      <img
                        src={item.icon || getFallbackCover(item)}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const fallback = getFallbackCover(item);
                          if (e.currentTarget.src !== fallback) {
                            e.currentTarget.src = fallback;
                          }
                        }}
                        className={`w-full h-full object-cover object-center transition-transform duration-500 ${
                          isPreviewReady ? 'scale-105 opacity-0' : 'group-hover:scale-105 opacity-100'
                        }`}
                      />

                      {/* Auto-Playing Muted YouTube Gameplay/Trailer Preview on Hover */}
                      {isPreviewReady && item.youtubeTrailerId && (
                        <iframe
                          src={`https://www.youtube.com/embed/${item.youtubeTrailerId}?autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&playsinline=1&loop=1&playlist=${item.youtubeTrailerId}`}
                          title={`${item.title} preview`}
                          allow="autoplay; encrypted-media"
                          className="absolute inset-0 w-full h-full border-none pointer-events-none scale-[1.14]"
                        />
                      )}

                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25 pointer-events-none" />

                      {/* Top-Left: Live Online Count & Optional Badge */}
                      <div className="absolute top-3 left-3 z-20 flex items-center gap-2 pointer-events-none">
                        {players.length > 0 && (
                          <span className="px-2.5 py-1 rounded-md bg-black/75 backdrop-blur-md border border-white/10 text-emerald-300 text-[11px] font-semibold flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            {players.length} online
                          </span>
                        )}
                        {item.badge && (
                          <span className="px-2.5 py-1 rounded-md bg-amber-400 text-zinc-950 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 shadow">
                            <Sparkles size={10} />
                            {item.badge}
                          </span>
                        )}
                      </div>

                      {/* Top-Right Hover Quick Actions: Favorite, Like & Copy Link */}
                      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                        <button
                          type="button"
                          onClick={(e) => toggleFavoriteGame(item.id, e)}
                          title={favoriteIds.includes(item.id) ? 'Remove Favorite' : 'Add Favorite'}
                          className={`w-8 h-8 rounded-lg backdrop-blur-md border flex items-center justify-center transition-colors cursor-pointer ${
                            favoriteIds.includes(item.id)
                              ? 'bg-amber-400/90 border-amber-200 text-zinc-950'
                              : 'bg-black/65 hover:bg-black/85 border-white/15 text-zinc-200'
                          }`}
                        >
                          <Star
                            size={14}
                            className={favoriteIds.includes(item.id) ? 'fill-zinc-950' : ''}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => toggleLikeGame(item.id, e)}
                          title={likedByMe ? 'Unlike' : 'Like'}
                          className={`w-8 h-8 rounded-lg backdrop-blur-md border flex items-center justify-center transition-colors cursor-pointer ${
                            likedByMe
                              ? 'bg-rose-500/80 border-rose-300/60 text-white'
                              : 'bg-black/65 hover:bg-black/85 border-white/15 text-zinc-200'
                          }`}
                        >
                          <Heart size={14} className={likedByMe ? 'fill-white' : ''} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleCopyGameLink(item, e)}
                          title="Copy game link"
                          className="w-8 h-8 rounded-lg bg-black/65 hover:bg-black/85 backdrop-blur-md border border-white/15 text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          {copiedId === item.id ? (
                            <Check size={14} className="text-emerald-400" />
                          ) : (
                            <Copy size={14} />
                          )}
                        </button>
                      </div>

                      {/* Bottom-Left Trailer Indicator while Previewing */}
                      {isPreviewReady && (
                        <div className="absolute bottom-3 left-3 z-20 px-2 py-0.5 rounded bg-black/70 backdrop-blur-sm border border-white/10 text-[10px] font-semibold text-zinc-200 pointer-events-none">
                          Trailer Preview · Muted
                        </div>
                      )}

                      {/* Bottom-Right Play Pill on Hover */}
                      <div className="absolute bottom-3 right-3 z-20 opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all duration-200">
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-black font-bold text-xs shadow-lg">
                          <Play size={12} fill="currentColor" />
                          Play
                        </span>
                      </div>
                    </div>

                    {/* Card Details & Hover-Expanded Info */}
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-bold text-[15px] text-white leading-snug truncate">
                            {item.title}
                          </h3>
                          <p className="text-xs text-zinc-400 truncate mt-0.5">
                            {item.creator || 'GalaxyTok'} · {item.category}
                          </p>
                        </div>
                      </div>

                      {/* Clean Unboxed Stats */}
                      <div className="mt-2.5 flex items-center gap-3 text-xs text-zinc-400">
                        <span className="inline-flex items-center gap-1">
                          <Eye size={13} className="text-zinc-500" />
                          {formatCompactCount(viewCount)} plays
                        </span>
                        <span className="text-zinc-600">·</span>
                        <span
                          className={`inline-flex items-center gap-1 ${
                            likedByMe ? 'text-rose-400 font-medium' : ''
                          }`}
                        >
                          <Heart
                            size={13}
                            className={likedByMe ? 'fill-rose-400 text-rose-400' : 'text-zinc-500'}
                          />
                          {formatCompactCount(likesList.length)}
                        </span>
                        {players.length > 0 && (
                          <>
                            <span className="text-zinc-600">·</span>
                            <span className="inline-flex items-center gap-1 text-emerald-400 truncate">
                              <Users size={13} />
                              {players[0].username}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Hover-Expanded Details Drawer ("Show more" + Description + Tags) */}
                      <div
                        className={`overflow-hidden transition-all duration-300 ${
                          isHovered || descExpanded
                            ? 'max-h-56 opacity-100 mt-3 pt-3 border-t border-white/[0.07]'
                            : 'max-h-0 opacity-0'
                        }`}
                      >
                        <p
                          className={`text-xs text-zinc-300 leading-relaxed ${
                            descExpanded ? '' : 'line-clamp-2'
                          }`}
                        >
                          {item.description}
                        </p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedDescIds((prev) => ({
                              ...prev,
                              [item.id]: !prev[item.id],
                            }));
                          }}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-400 hover:text-white transition-colors cursor-pointer"
                        >
                          <span>{descExpanded ? 'Show less' : 'Show more'}</span>
                          {descExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>

                        {item.tags?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2.5">
                            {item.tags.slice(0, 4).map((tag) => (
                              <span
                                key={tag}
                                className="text-[10px] font-medium text-zinc-400 bg-white/[0.05] px-2 py-0.5 rounded"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          {/* Editorial Bottom Section: "What are the most similar genres?" */}
          {!isAppsMode && (
          <section className="mt-16 pt-10 border-t border-white/[0.08]">
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
                  <Compass size={18} className="text-zinc-400" />
                  What are the most similar genres?
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                  Jump into curated collections across The Playground
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {SIMILAR_GENRE_CARDS.map((card) => (
                <button
                  key={card.category}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(card.category);
                    gridTopRef.current?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className={`text-left rounded-2xl p-5 bg-gradient-to-br ${card.accent} border hover:border-white/30 transition-all cursor-pointer group`}
                >
                  <h3 className="text-sm font-bold text-white group-hover:underline">
                    {card.title}
                  </h3>
                  <p className="text-xs text-zinc-300/90 mt-1.5 leading-relaxed">
                    {card.subtitle}
                  </p>
                </button>
              ))}
            </div>
          </section>
          )}

          {/* DMCA & Footer Strip */}
          <footer className="mt-12 rounded-2xl bg-[#141416] border border-white/[0.08] p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-pink-500/10 border border-pink-500/20 text-pink-400 flex items-center justify-center shrink-0">
                <Scale size={20} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">
                  DMCA &amp; Copyright Takedown Policy
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5 max-w-2xl">
                  If any title infringes your copyright, review our 40-paragraph DMCA policy or email{' '}
                  <a
                    href="mailto:darden.networkproxys@gmail.com"
                    className="text-pink-400 font-semibold hover:underline select-text"
                  >
                    darden.networkproxys@gmail.com
                  </a>
                  .
                </p>
              </div>
            </div>
            <Link
              to="/dmca"
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-bold text-xs tracking-wide shrink-0 flex items-center gap-2 transition-colors"
            >
              <FileText size={14} />
              <span>Open DMCA Page</span>
            </Link>
          </footer>
        </div>
      </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {/* Animation #2: Slot-Machine / Roulette Mystery Game Modal */}
        {showRouletteModal && rouletteTrack.length > 0 && (
          <motion.div
            key="mystery-roulette-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[2100] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="w-full max-w-2xl rounded-2xl bg-[#141418] border border-white/15 shadow-2xl overflow-hidden text-white"
            >
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Dices size={18} className="text-indigo-400" />
                  <h3 className="text-base font-extrabold tracking-tight">Mystery Pick Roulette</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRouletteModal(false)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-5 sm:p-6">
                {/* Slot Viewport */}
                <div className="relative h-44 rounded-xl bg-[#0b0b0e] border border-white/10 overflow-hidden">
                  {/* Center Winner Indicator */}
                  <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[176px] border-2 border-amber-400 rounded-xl z-20 pointer-events-none shadow-[0_0_24px_rgba(251,191,36,0.25)]" />
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-0.5 h-3 bg-amber-400 z-20 pointer-events-none" />
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-0.5 h-3 bg-amber-400 z-20 pointer-events-none" />

                  <motion.div
                    key={rouletteSpinId}
                    initial={{ x: 'calc(50% - 88px)' }}
                    animate={{ x: `calc(50% - ${rouletteWinnerIndex * 188 + 88}px)` }}
                    transition={
                      isLowQuality
                        ? { duration: 0.2 }
                        : { duration: 2.55, ease: [0.12, 0.9, 0.2, 1] }
                    }
                    onAnimationComplete={() => setRouletteSettled(true)}
                    className="flex items-center gap-3 h-full will-change-transform"
                  >
                    {rouletteTrack.map((rItem, idx) => {
                      const isWinner = rouletteSettled && idx === rouletteWinnerIndex;
                      return (
                        <div
                          key={`${rouletteSpinId}-${idx}-${rItem.id}`}
                          className={`w-[176px] shrink-0 rounded-xl overflow-hidden border transition-all ${
                            isWinner
                              ? 'border-amber-300 scale-[1.03] bg-[#1e1e26]'
                              : 'border-white/10 bg-[#16161b] opacity-85'
                          }`}
                        >
                          <div className="aspect-video w-full bg-zinc-900 overflow-hidden">
                            <img
                              src={rItem.icon || getFallbackCover(rItem)}
                              alt={rItem.title}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                const fallback = getFallbackCover(rItem);
                                if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                              }}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="px-2.5 py-2">
                            <p className="text-xs font-bold text-white truncate">{rItem.title}</p>
                            <p className="text-[10px] text-zinc-400 truncate">{rItem.category}</p>
                          </div>
                        </div>
                      );
                    })}
                  </motion.div>
                </div>

                {/* Winner Summary + Controls */}
                <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    {rouletteSettled ? (
                      <>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          Selected Title · {rouletteTrack[rouletteWinnerIndex].category}
                        </p>
                        <h4 className="text-lg font-extrabold text-white truncate mt-0.5">
                          {rouletteTrack[rouletteWinnerIndex].title}
                        </h4>
                        <p className="text-xs text-zinc-400 line-clamp-1 mt-0.5">
                          {rouletteTrack[rouletteWinnerIndex].description}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm font-semibold text-zinc-400">
                        Spinning The Playground...
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={openMysteryRoulette}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold text-white cursor-pointer transition-colors"
                    >
                      <Dices size={14} />
                      <span>Spin Again</span>
                    </button>
                    <button
                      type="button"
                      disabled={!rouletteSettled}
                      onClick={() => {
                        const winItem = rouletteTrack[rouletteWinnerIndex];
                        setShowRouletteModal(false);
                        if (winItem) handleItemClick(winItem);
                      }}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-40 text-black text-xs font-extrabold cursor-pointer transition-colors"
                    >
                      <Play size={13} fill="currentColor" />
                      <span>Play Now</span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
        {showSuggestModal && (
          <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="bg-[#161619] border border-white/10 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl text-white"
            >
              <div className="p-5 border-b border-white/10 flex items-center justify-between">
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Lightbulb size={18} className="text-amber-400" />
                  Suggest Game or App
                </h3>
                <button
                  type="button"
                  onClick={() => setShowSuggestModal(false)}
                  className="p-1.5 hover:bg-white/10 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 space-y-5">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                    Category
                  </label>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-[#0f0f10] border border-white/10 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setSuggestionData((prev) => ({ ...prev, type: 'game' }))}
                      className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        suggestionData.type === 'game'
                          ? 'bg-white text-black'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Game
                    </button>
                    <button
                      type="button"
                      onClick={() => setSuggestionData((prev) => ({ ...prev, type: 'app' }))}
                      className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        suggestionData.type === 'app'
                          ? 'bg-white text-black'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      App
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Name of the {suggestionData.type}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Minecraft, Geometry Dash..."
                    value={suggestionData.name}
                    onChange={(e) =>
                      setSuggestionData((prev) => ({ ...prev, name: e.target.value }))
                    }
                    className="w-full bg-[#0f0f10] border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-white/30 text-white select-text cursor-text"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Why add it?
                  </label>
                  <textarea
                    placeholder="Tell us what makes this title fun..."
                    value={suggestionData.description}
                    onChange={(e) =>
                      setSuggestionData((prev) => ({ ...prev, description: e.target.value }))
                    }
                    className="w-full bg-[#0f0f10] border border-white/10 rounded-xl p-4 text-sm outline-none focus:border-white/30 h-28 resize-none text-white select-text cursor-text"
                  />
                </div>

                {suggestFeedback && (
                  <p className="text-xs font-medium text-emerald-400">{suggestFeedback}</p>
                )}

                <button
                  type="button"
                  disabled={!suggestionData.name || !suggestionData.description || isSubmitting}
                  onClick={handleSuggest}
                  className="w-full py-3 bg-white hover:bg-zinc-200 text-black rounded-xl font-bold text-xs uppercase tracking-wider transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSubmitting ? (
                    'Sending...'
                  ) : (
                    <>
                      <Send size={15} /> Submit Suggestion
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* GTA V|VI Safety Removal Notice Modal */}
        {gtaFlowStep === 'removed_notice' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: gtaModalSpinning ? 0 : 1 }}
            transition={{ duration: 0.6 }}
            className="fixed inset-0 z-[3000] bg-black/95 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
          >
            <motion.div
              key="gta-removed-notice-modal"
              initial={{ scale: 0.85, opacity: 0, rotate: 0 }}
              animate={
                gtaModalSpinning
                  ? { rotate: 720, scale: 0, opacity: 0 }
                  : { rotate: 0, scale: 1, opacity: 1 }
              }
              transition={
                gtaModalSpinning
                  ? { duration: 0.65, ease: 'easeInOut' }
                  : { type: 'spring', damping: 24, stiffness: 260 }
              }
              className="w-full max-w-xl bg-zinc-950 border-2 border-red-600 rounded-3xl p-6 sm:p-8 text-white shadow-2xl shadow-red-600/30 relative my-auto text-center"
            >
              <button
                type="button"
                onClick={handleReturnToGamesMenu}
                className="absolute top-4 right-4 p-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-full transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X size={20} />
              </button>

              <div className="w-20 h-20 rounded-2xl bg-red-600/20 border-2 border-red-500 flex items-center justify-center text-red-500 mx-auto mb-5 animate-pulse">
                <AlertTriangle size={44} />
              </div>

              <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-widest bg-red-500/10 text-red-400 border border-red-500/30 mb-3 inline-block">
                GTA V|VI — Temporarily Removed
              </span>

              <p className="text-zinc-100 text-base sm:text-lg font-bold leading-relaxed mb-6">
                This game was not deleted because of the DMCA, it was actually removed because the
                warning was not enough to you guys, to not BOOKMARK THE LINK!!! and one of you did
                and got your computer taken, I&apos;m removing this for the safely for you guys. Be
                prepared for GTA 4, GTA 3, etc.
              </p>

              <button
                type="button"
                onClick={handleReturnToGamesMenu}
                disabled={gtaModalSpinning}
                className="w-full py-4 px-6 rounded-2xl font-black text-sm uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white shadow-red-600/30 cursor-pointer hover:scale-[1.01] active:scale-95 disabled:opacity-60"
              >
                <span>Back to Games &amp; Apps Menu ({gtaRedirectCountdown}s)</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

const DMCA_EMAIL = 'darden.networkproxys@gmail.com';

const DMCA_POLICY_PARAGRAPHS: string[] = [
  '1. At GalaxyTok, we respect intellectual property rights, original game creators, indie developers, publishers, and trademark holders around the world. If you believe any game, embedded web experience, thumbnail image, or application listed on our platform copies your work or infringes your copyright, you have the full right to submit a DMCA takedown request and request removal.',
  '2. Every copyright takedown report and DMCA inquiry must be sent directly to our official developer compliance inbox at darden.networkproxys@gmail.com. Routing all copyright claims to this dedicated address ensures that our engineering and moderation team sees your message promptly instead of letting it get lost in general feedback.',
  '3. To process your takedown report accurately and without unnecessary delay, your email must clearly include four required details: the Date of your report, your Full Name, the exact Name of the Game (or app) involved, and an explicit explanation of How You Want It Removed for copyright compliance.',
  '4. Including the Date helps our compliance team establish a verifiable timeline under the Digital Millennium Copyright Act, track response deadlines against our internal service-level targets, and document when a claim was first filed and received by GalaxyTok.',
  '5. Providing your Full Name (along with your studio name, publisher organization, or authorized legal representative capacity if applicable) enables us to verify that the request comes from a real rights holder or someone legally authorized to act on the copyright owner’s behalf.',
  '6. Specifying the exact Name of the Game as shown inside The Playground (plus any alternate title, URL, or screenshot if helpful) allows our developers to pinpoint the precise catalog entry in our database and eliminate confusion between similarly named titles or fan-made mods.',
  '7. Describing How You Want It Removed for copyright lets you control the exact remedy you expect—for example, whether you want complete deletion of the game and its playable HTML file, removal of the external iframe link, stripping of promotional thumbnails, or replacement with non-infringing attribution.',
  '8. Once your email arrives at darden.networkproxys@gmail.com, an automated or manual intake check logs the timestamp and assigns your claim a unique internal review reference so every action taken on the reported game can be audited later.',
  '9. Initial intake triage begins immediately upon staff review, typically within 12 to 24 hours of receiving your message. During this first phase, a developer checks that the four essential elements—date, name, game title, and requested copyright removal method—are clearly stated.',
  '10. If your message is missing minor formatting details but unmistakably identifies your copyrighted game and demands removal, we will still place the game under preliminary review rather than discarding your notice on a technicality, while replying to confirm any missing identification details.',
  '11. After validating that the notice matches a live game or app on GalaxyTok, our team inspects the catalog configuration in our source data, static game archives, and public media folders to map every single reference linked to that reported game.',
  '12. When a game is determined to be a copied build, unauthorized mirror, or unapproved HTML wrapper of your copyrighted software, we immediately initiate temporary quarantine by disabling public launch access so users can no longer open or stream the game while final cleanup runs.',
  '13. Temporary quarantine usually takes effect within 24 hours of verification and can happen within just a few hours when a claim clearly shows direct unauthorized copying of commercial or indie software.',
  '14. Following quarantine, our developers permanently remove the game card from the active Games & Apps catalog array so the title, category entry, and player-count badge disappear completely from the Browse view and search results.',
  '15. In addition to removing the card from the storefront UI, we purge any hosted HTML wrapper files, local script bundles, or stored third-party embed URLs associated with that game so the underlying game cannot be loaded even via direct URL paths.',
  '16. If your copyright removal request also covers promotional artwork, store cover photos, or thumbnail icons displayed on GalaxyTok, we strip those image URLs and cached preview references alongside the game binary or HTML source.',
  '17. Sometimes a user-requested copyright notice specifies partial remediation—such as keeping a legitimate external credit link while removing a copied local file, or deleting only an unauthorized modified version rather than another licensed build. We carefully follow the exact removal method you specify in your email.',
  '18. We also scan our codebase and asset directories for duplicate filenames, alternate spellings, or earlier backup mirrors of the reported game so an infringing copy does not remain accessible under a slightly different slug or ID.',
  '19. For external embedded games where the code itself lives on an upstream third-party host rather than our own repository, we immediately delist the entry, break the iframe connection, and block the external endpoint from appearing anywhere inside GalaxyTok.',
  '20. When a reported game is connected to active user presence statuses (such as "Currently Playing" indicators on user profiles), those references are also cleared automatically once the game is disabled and removed from the live directory.',
  '21. While we execute permanent removal, our team records a cryptographic hash or internal identifier of the removed game file and its blocked source URLs in our private moderation blocklist to prevent future re-submissions.',
  '22. Maintaining that internal takedown blocklist guarantees that well-meaning community members who submit "Suggest New" game requests cannot accidentally persuade staff to re-add a title that was already taken down under your copyright claim.',
  '23. Every removal step—from catalog entry deletion to public asset purging and build regeneration—is tested against both desktop and mobile navigation routes to verify that no stale page, cached card, or broken iframe lingers on the site.',
  '24. After removing the files and updating the production bundle, we redeploy the updated build so CDN edges, static hosting servers, and browser entry bundles stop serving the removed game globally.',
  '25. For clients whose browsers still hold temporary local cache data, our updated application manifests force a fresh catalog load on their next visit so the taken-down game vanishes cleanly without manual browser resets.',
  '26. Across standard verified DMCA reports sent to darden.networkproxys@gmail.com, our target timeline is 12 to 24 hours for initial receipt acknowledgment and preliminary assessment.',
  '27. Immediate access restriction or temporary hiding of a clearly infringing copied game is completed within 24 to 48 hours of receiving a complete takedown notice.',
  '28. Full permanent takedown—including source catalog removal, hosted HTML deletion, thumbnail stripping, and live production deployment—is typically finished within 48 to 72 hours (2 to 3 days) from the time your complete email arrives.',
  '29. In more complex cases—such as disputes involving multiple co-developers, unclear ownership documentation, multi-part game series, or third-party licensing questions—final permanent resolution may take up to 3 to 5 business days while we complete thorough verification.',
  '30. During weekends, school holidays, or peak academic exam periods when our student-developer maintainers monitor the inbox in shifts, initial response times may stretch slightly toward the 48-hour mark, though urgent clear-cut piracy claims remain top priority.',
  '31. As soon as the game has been completely removed according to your instructions, we send a written confirmation reply back to the email address you used to contact darden.networkproxys@gmail.com.',
  '32. That completion email confirms the exact date the takedown finished, lists the removed game name and assets, verifies how the copyright material was handled, and provides a point of contact in case you ever spot residual copies.',
  '33. If we require clarification before acting—for example, if an email mentions a franchise broadly without specifying which title in the catalog was copied, or omits how you want the copyright removed—we will write back promptly asking only for the specific missing detail.',
  '34. We evaluate every copyright notice under good-faith standards and never charge any fee to file a DMCA takedown notice, verify ownership, or execute permanent removal of infringing software.',
  '35. If a developer or uploader believes a game was mistakenly identified or removed in error, they may submit a formal written explanation with proof of open-source licensing or written distribution permission to the same compliance address for manual review.',
  '36. Under standard DMCA counter-notification timelines, if a valid counter-notice backed by clear licensing proof is received, we notify the original complainant and wait 10 to 14 business days before considering any restoration—and never restore commercially copyrighted games without explicit owner consent.',
  '37. Users or submitters who repeatedly upload or request unauthorized copies of copyrighted games after warnings face restrictions on submitting new game suggestions or sharing links on GalaxyTok.',
  '38. Beyond reactive DMCA processing, GalaxyTok developers conduct periodic catalog reviews to replace unofficial assets, verify third-party embed permissions, and remove risky or unverified links before complaints ever arise.',
  '39. By maintaining transparent communication through darden.networkproxys@gmail.com and adhering strictly to clear 24-to-72-hour takedown workflows, we aim to protect creators’ hard work while keeping our educational community safe and compliant.',
  '40. Thank you for helping keep GalaxyTok respectful of original creators; whenever you need any copied game or copyrighted material removed, email darden.networkproxys@gmail.com with the Date, your Name, the Game Name, and How You Want It Removed for copyright, and our team will take swift, thorough action.',
];

export function DMCAPage() {
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedTemplate, setCopiedTemplate] = useState(false);
  const [claimDate, setClaimDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [claimName, setClaimName] = useState('');
  const [claimGame, setClaimGame] = useState('');
  const [claimRemovalMethod, setClaimRemovalMethod] = useState('');

  const handleCopyEmail = () => {
    try {
      navigator.clipboard.writeText(DMCA_EMAIL);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {}
  };

  const formattedBody = [
    'DMCA / Copyright Removal Request - GalaxyTok',
    '',
    `Date: ${claimDate || '[Insert Date]'}`,
    `Full Name / Rights Holder: ${claimName.trim() || '[Insert Your Full Name]'}`,
    `Game / App Name: ${claimGame.trim() || '[Insert Exact Game Name]'}`,
    `How You Want It Removed for Copyright: ${
      claimRemovalMethod.trim() ||
      '[Explain how you want this game/copyright removed — e.g. complete deletion of game, iframe URL, and thumbnail]'
    }`,
    '',
    'I state in good faith that the use of the copyrighted material described above is not authorized by the copyright owner, its agent, or the law.',
  ].join('\n');

  const mailtoHref = `mailto:${DMCA_EMAIL}?subject=${encodeURIComponent(
    `DMCA Takedown Request${claimGame.trim() ? `: ${claimGame.trim()}` : ''}`
  )}&body=${encodeURIComponent(formattedBody)}`;

  const handleCopyTemplate = () => {
    try {
      navigator.clipboard.writeText(
        `To: ${DMCA_EMAIL}\nSubject: DMCA Takedown Request\n\n${formattedBody}`
      );
      setCopiedTemplate(true);
      setTimeout(() => setCopiedTemplate(false), 2000);
    } catch {}
  };

  return (
    <div className="w-full h-full bg-zinc-50 dark:bg-zinc-950 overflow-y-auto p-4 sm:p-8 select-text">
      <div className="max-w-4xl mx-auto pb-24 space-y-8">
        {/* Back Nav */}
        <div className="flex items-center justify-between gap-4">
          <Link
            to="/games-apps"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-black uppercase tracking-widest text-zinc-700 dark:text-zinc-200 hover:border-pink-500 transition-colors"
          >
            <ArrowLeft size={14} />
            <span>Back to Games &amp; Apps</span>
          </Link>
          <span className="px-3 py-1.5 rounded-full bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/20 text-[11px] font-black uppercase tracking-widest">
            40-Paragraph DMCA Policy
          </span>
        </div>

        {/* Top: Title & 40-Paragraph Policy */}
        <div className="rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 sm:p-10 shadow-xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 border-b border-zinc-200 dark:border-zinc-800 pb-6">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-pink-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-pink-600/25 shrink-0">
              <Scale size={32} />
            </div>
            <div className="flex-1">
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-zinc-900 dark:text-white">
                DMCA &amp; Copyright Removal
              </h1>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-300 font-medium mt-1">
                If we copied any game or application, copyright owners can request us to take it
                down immediately.
              </p>
            </div>
            <span className="text-xs font-black uppercase tracking-widest text-pink-500 shrink-0 self-start sm:self-center">
              {DMCA_POLICY_PARAGRAPHS.length} Paragraphs
            </span>
          </div>

          <div>
            <h2 className="text-2xl font-black tracking-tight text-zinc-900 dark:text-white">
              Complete DMCA Handling, Game Removal &amp; Timeline Policy
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              40 detailed paragraphs covering how we review DMCA reports, what we do to reported
              games, and exact takedown timeframes.
            </p>
          </div>

          <div className="space-y-4">
            {DMCA_POLICY_PARAGRAPHS.map((paragraph, idx) => (
              <p
                key={idx}
                className="text-sm sm:text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-300 bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800/70 rounded-2xl px-5 py-4"
              >
                {paragraph}
              </p>
            ))}
          </div>
        </div>

        {/* Middle: Official DMCA Email & Required Info */}
        <div className="rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 sm:p-10 shadow-xl relative overflow-hidden">
          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-950 border-2 border-pink-500/40 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-pink-500/15 text-pink-500 flex items-center justify-center shrink-0">
                <Mail size={22} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-black uppercase tracking-widest text-zinc-400">
                  Send All DMCA Takedown Reports To
                </p>
                <a
                  href={`mailto:${DMCA_EMAIL}`}
                  className="text-base sm:text-xl font-black text-pink-600 dark:text-pink-400 hover:underline break-all"
                >
                  {DMCA_EMAIL}
                </a>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyEmail}
                className="px-4 py-2.5 rounded-xl bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-900 dark:text-white font-black text-xs uppercase tracking-wider flex items-center gap-1.5 transition-colors"
              >
                {copiedEmail ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                <span>{copiedEmail ? 'Copied' : 'Copy Email'}</span>
              </button>
              <a
                href={mailtoHref}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 text-white font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md shadow-pink-600/20 transition-all"
              >
                <Send size={14} />
                <span>Email Us</span>
              </a>
            </div>
          </div>

          {/* 4 Required Submission Details */}
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-pink-500 mb-1">
                1. Required
              </p>
              <h3 className="font-black text-sm text-zinc-900 dark:text-white">The Date</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Include the exact date you are sending your DMCA notice.
              </p>
            </div>
            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-pink-500 mb-1">
                2. Required
              </p>
              <h3 className="font-black text-sm text-zinc-900 dark:text-white">Your Name</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Provide your full name (and studio or company if applicable).
              </p>
            </div>
            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-pink-500 mb-1">
                3. Required
              </p>
              <h3 className="font-black text-sm text-zinc-900 dark:text-white">The Game</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Name the exact game or app that you believe was copied.
              </p>
            </div>
            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-pink-500 mb-1">
                4. Required
              </p>
              <h3 className="font-black text-sm text-zinc-900 dark:text-white">How to Remove It</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                State clearly how you want it removed for copyright compliance.
              </p>
            </div>
          </div>

          {/* Quick Timeline & Action Highlights */}
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-emerald-500/5 border border-emerald-500/20 p-4 flex items-start gap-3">
              <ShieldCheck size={20} className="text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-black text-xs uppercase tracking-wider text-zinc-900 dark:text-white">
                  How We Handle Reports
                </h4>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Verified reports emailed to {DMCA_EMAIL} are triaged immediately using your date,
                  name, game, and removal terms.
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-amber-500/5 border border-amber-500/20 p-4 flex items-start gap-3">
              <Trash2 size={20} className="text-amber-500 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-black text-xs uppercase tracking-wider text-zinc-900 dark:text-white">
                  What We Do to the Game
                </h4>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  We quarantine launch access, delete catalog cards, purge hosted HTML/embed URLs,
                  strip thumbnails, and blocklist re-uploads.
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-indigo-500/5 border border-indigo-500/20 p-4 flex items-start gap-3">
              <Clock size={20} className="text-indigo-500 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-black text-xs uppercase tracking-wider text-zinc-900 dark:text-white">
                  How Long Takedown Takes
                </h4>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  24h initial reply, 24–48h temporary delisting, and 48–72h (up to 3–5 business
                  days for complex claims) for full removal.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom: Send Report Now */}
        <div className="rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 shadow-lg">
          <h2 className="text-xl font-black text-zinc-900 dark:text-white tracking-tight mb-1">
            Send Report Now
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mb-5">
            Fill in the Date, your Name, the Game name, and How you want it removed for copyright,
            then send directly to{' '}
            <span className="font-bold text-zinc-800 dark:text-zinc-200">{DMCA_EMAIL}</span>.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-1.5">
                Date
              </label>
              <input
                type="date"
                value={claimDate}
                onChange={(e) => setClaimDate(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-zinc-900 dark:text-white outline-none focus:border-pink-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-1.5">
                Your Full Name
              </label>
              <input
                type="text"
                value={claimName}
                onChange={(e) => setClaimName(e.target.value)}
                placeholder="e.g. Alex Johnson / Studio"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-zinc-900 dark:text-white outline-none focus:border-pink-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-1.5">
                Game Name
              </label>
              <input
                type="text"
                value={claimGame}
                onChange={(e) => setClaimGame(e.target.value)}
                placeholder="Exact game or app title"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-zinc-900 dark:text-white outline-none focus:border-pink-500"
              />
            </div>
          </div>
          <div className="mb-4">
            <label className="block text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-1.5">
              How You Want It Removed for Copyright
            </label>
            <textarea
              rows={3}
              value={claimRemovalMethod}
              onChange={(e) => setClaimRemovalMethod(e.target.value)}
              placeholder="Tell us exactly how you want the game removed (e.g. completely remove the game card, hosted HTML file, embed link, and thumbnail image)..."
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-zinc-900 dark:text-white outline-none focus:border-pink-500 resize-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={mailtoHref}
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-pink-600 to-indigo-600 hover:from-pink-500 hover:to-indigo-500 text-white font-black text-xs uppercase tracking-widest flex items-center gap-2 shadow-lg shadow-pink-600/20"
            >
              <Send size={14} />
              <span>Send Report Now</span>
            </a>
            <button
              type="button"
              onClick={handleCopyTemplate}
              className="px-5 py-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 font-black text-xs uppercase tracking-widest flex items-center gap-2 transition-colors"
            >
              {copiedTemplate ? (
                <Check size={14} className="text-emerald-500" />
              ) : (
                <Copy size={14} />
              )}
              <span>{copiedTemplate ? 'Copied Notice Template' : 'Copy Formatted Notice'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
