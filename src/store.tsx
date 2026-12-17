import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, Video, AppNotification } from './types';
import { getUsers, getVideos, initDb, handleWriteQuotaError, getCachedUserById, upsertUserInCache, getUserFresh, isReadQuotaBlocked } from './lib/db';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from './lib/firebase';

export type QualityMode = 'low' | 'high';

type AppState = {
  currentUser: User | null;
  setCurrentUser: (user: User | null) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  qualityMode: QualityMode | null;
  setQualityMode: (mode: QualityMode) => void;
  showQualityModal: boolean;
  setShowQualityModal: (val: boolean) => void;
  isLoading: boolean;
  introPhase: 'loading' | 'merging' | 'expanding' | 'done';
  setIntroPhase: (phase: 'loading' | 'merging' | 'expanding' | 'done') => void;
  showAuthModal: boolean;
  setShowAuthModal: (val: boolean) => void;
  isGameActive: boolean;
  setIsGameActive: (val: boolean) => void;
  activeGameUrl: string;
  setActiveGameUrl: (url: string) => void;
  activeGameTitle: string | null;
  setActiveGameTitle: (title: string | null) => void;
  miniPlayerActive: boolean;
  setMiniPlayerActive: (val: boolean) => void;
  miniPlayerUrl: string;
  setMiniPlayerUrl: (url: string) => void;
  miniPlayerTitle: string;
  setMiniPlayerTitle: (title: string) => void;
  activeStory: { userId: string; user: User } | null;
  setActiveStory: (story: { userId: string; user: User } | null) => void;
  isCalling: boolean;
  setIsCalling: (val: boolean) => void;
  callData: { user: User; type: 'voice' | 'video' } | null;
  setCallData: (data: { user: User; type: 'voice' | 'video' } | null) => void;
  selectedCameraId: string;
  setSelectedCameraId: (id: string) => void;
  listenAlongHostId: string | null;
  setListenAlongHostId: (id: string | null) => void;
  panicMode: boolean;
  setPanicMode: (val: boolean) => void;
  togglePanicMode: () => void;
  panicKeyMode: 'both' | 'backquote' | 'tab';
  setPanicKeyMode: (mode: 'both' | 'backquote' | 'tab') => void;
  isStoryModeFullscreen: boolean;
  setIsStoryModeFullscreen: (val: boolean) => void;
  isWindows11Covering: boolean;
  setIsWindows11Covering: (val: boolean) => void;
  privacyBlurAutoOnLeave: boolean;
  setPrivacyBlurAutoOnLeave: (val: boolean) => void;
  privacyBlurLocked: boolean;
  setPrivacyBlurLocked: (val: boolean) => void;
  togglePrivacyBlurLocked: () => void;
  isPrivacyBlurred: boolean;
  isDmPrivacyBlurred: boolean;
};

const StoreContext = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [introPhase, setIntroPhase] = useState<'loading' | 'merging' | 'expanding' | 'done'>('loading');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isGameActive, setIsGameActive] = useState(false);
  const [activeGameUrl, setActiveGameUrl] = useState('');
  const [activeGameTitle, setActiveGameTitle] = useState<string | null>(null);
  const [miniPlayerActive, setMiniPlayerActive] = useState(false);
  const [miniPlayerUrl, setMiniPlayerUrl] = useState('');
  const [miniPlayerTitle, setMiniPlayerTitle] = useState('');
  const [activeStory, setActiveStory] = useState<{ userId: string; user: User } | null>(null);
  const [isCalling, setIsCalling] = useState(false);
  const [callData, setCallData] = useState<{ user: User; type: 'voice' | 'video' } | null>(null);
  const [listenAlongHostId, setListenAlongHostId] = useState<string | null>(null);
  const [panicMode, setPanicModeState] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('ct_teacher_leak_waiting') === '1';
    } catch {
      return false;
    }
  });
  const setPanicMode = (val: boolean) => {
    setPanicModeState(val);
    if (!val) {
      try {
        sessionStorage.removeItem('ct_teacher_leak_waiting');
      } catch {}
    }
  };
  const [isStoryModeFullscreen, setIsStoryModeFullscreen] = useState(false);
  const [isWindows11Covering, setIsWindows11Covering] = useState(false);
  const [privacyBlurAutoOnLeave, setPrivacyBlurAutoOnLeaveState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ct_privacy_blur_auto') !== 'false';
    } catch {
      return true;
    }
  });
  const setPrivacyBlurAutoOnLeave = (val: boolean) => {
    setPrivacyBlurAutoOnLeaveState(val);
    try {
      localStorage.setItem('ct_privacy_blur_auto', String(val));
    } catch {}
  };
  const [privacyBlurLocked, setPrivacyBlurLockedState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ct_privacy_blur_locked_v2') === 'true';
    } catch {
      return false;
    }
  });
  const [cursorOutsideWindow, setCursorOutsideWindow] = useState(false);
  const setPrivacyBlurLocked = (val: boolean) => {
    setPrivacyBlurLockedState(val);
    try {
      localStorage.setItem('ct_privacy_blur_locked_v2', String(val));
    } catch {}
  };
  const togglePrivacyBlurLocked = () => {
    setPrivacyBlurLockedState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ct_privacy_blur_locked_v2', String(next));
      } catch {}
      return next;
    });
  };
  const isCursorOffBlurred =
    !isStoryModeFullscreen &&
    !isWindows11Covering &&
    !panicMode &&
    privacyBlurAutoOnLeave &&
    cursorOutsideWindow;
  const isPrivacyBlurred =
    !isStoryModeFullscreen &&
    !isWindows11Covering &&
    !panicMode &&
    (privacyBlurLocked || isCursorOffBlurred);
  const isDmPrivacyBlurred =
    !isStoryModeFullscreen &&
    !isWindows11Covering &&
    !panicMode;

  useEffect(() => {
    if (!privacyBlurAutoOnLeave || isStoryModeFullscreen || isWindows11Covering || panicMode) {
      setCursorOutsideWindow(false);
      return;
    }

    const handleMouseLeave = (e: MouseEvent) => {
      const outOfBounds =
        e.clientX <= 0 ||
        e.clientY <= 0 ||
        e.clientX >= window.innerWidth ||
        e.clientY >= window.innerHeight;
      if (outOfBounds) {
        setCursorOutsideWindow(true);
        return;
      }
      if (!e.relatedTarget) {
        const elAtPoint = document.elementFromPoint(e.clientX, e.clientY);
        const movedIntoIframe =
          elAtPoint?.tagName === 'IFRAME' ||
          Boolean(elAtPoint?.closest('iframe')) ||
          document.activeElement?.tagName === 'IFRAME';
        if (!movedIntoIframe) {
          setCursorOutsideWindow(true);
        }
      }
    };

    const handleMouseEnter = () => {
      setCursorOutsideWindow((prev) => (prev ? false : prev));
    };

    const handleWindowBlur = () => {
      if (document.activeElement?.tagName !== 'IFRAME') {
        setCursorOutsideWindow(true);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setCursorOutsideWindow(true);
      } else {
        setCursorOutsideWindow(false);
      }
    };

    document.documentElement.addEventListener('mouseleave', handleMouseLeave);
    document.documentElement.addEventListener('mouseenter', handleMouseEnter);
    document.documentElement.addEventListener('mousemove', handleMouseEnter, { passive: true });
    window.addEventListener('pointerdown', handleMouseEnter, { passive: true });
    window.addEventListener('focus', handleMouseEnter);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.documentElement.removeEventListener('mouseleave', handleMouseLeave);
      document.documentElement.removeEventListener('mouseenter', handleMouseEnter);
      document.documentElement.removeEventListener('mousemove', handleMouseEnter);
      window.removeEventListener('pointerdown', handleMouseEnter);
      window.removeEventListener('focus', handleMouseEnter);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [privacyBlurAutoOnLeave, isStoryModeFullscreen, isWindows11Covering, panicMode]);

  useEffect(() => {
    document.documentElement.dataset.privacyBlur = isPrivacyBlurred ? 'true' : 'false';
    document.documentElement.dataset.cursorOffBlur = isCursorOffBlurred ? 'true' : 'false';
    document.documentElement.dataset.dmPrivacyBlur = isDmPrivacyBlurred ? 'true' : 'false';
    return () => {
      delete document.documentElement.dataset.privacyBlur;
      delete document.documentElement.dataset.cursorOffBlur;
      delete document.documentElement.dataset.dmPrivacyBlur;
    };
  }, [isPrivacyBlurred, isCursorOffBlurred, isDmPrivacyBlurred]);
  const [panicKeyMode, setPanicKeyModeState] = useState<'both' | 'backquote' | 'tab'>(() => {
    try {
      const saved = localStorage.getItem('ct_panic_key_mode');
      if (saved === 'backquote' || saved === 'tab' || saved === 'both') return saved;
    } catch {}
    return 'both';
  });
  const setPanicKeyMode = (mode: 'both' | 'backquote' | 'tab') => {
    setPanicKeyModeState(mode);
    try {
      localStorage.setItem('ct_panic_key_mode', mode);
    } catch {}
  };
  const togglePanicMode = () => {
    setPanicModeState((prev) => {
      const next = !prev;
      if (!next) {
        try {
          sessionStorage.removeItem('ct_teacher_leak_waiting');
        } catch {}
      }
      return next;
    });
  };
  const [selectedCameraId, setSelectedCameraIdState] = useState<string>(() => {
    return localStorage.getItem('preferredCameraId') || '';
  });
  const setSelectedCameraId = (id: string) => {
    setSelectedCameraIdState(id);
    localStorage.setItem('preferredCameraId', id);
  };
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('theme') as 'light' | 'dark') || 'light';
  });
  const [qualityMode, setQualityModeState] = useState<QualityMode | null>(() => {
    const saved = localStorage.getItem('ct_quality_mode');
    return saved === 'low' || saved === 'high' ? saved : null;
  });
  const [showQualityModal, setShowQualityModal] = useState<boolean>(() => {
    const saved = localStorage.getItem('ct_quality_mode');
    return saved !== 'low' && saved !== 'high';
  });
  const [isLoading, setIsLoading] = useState(true);

  const setQualityMode = (mode: QualityMode) => {
    setQualityModeState(mode);
    setShowQualityModal(false);
    try {
      localStorage.setItem('ct_quality_mode', mode);
    } catch {}
  };

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.classList.toggle('low-quality', qualityMode === 'low');
    document.documentElement.classList.toggle('high-quality', qualityMode !== 'low');
  }, [qualityMode]);

  useEffect(() => {
    if (!isGameActive && isStoryModeFullscreen) {
      setIsStoryModeFullscreen(false);
    }
  }, [isGameActive, isStoryModeFullscreen]);

  useEffect(() => {
    document.documentElement.classList.toggle('story-mode-fullscreen', isStoryModeFullscreen);
    return () => {
      document.documentElement.classList.remove('story-mode-fullscreen');
    };
  }, [isStoryModeFullscreen]);

  useEffect(() => {
    if (isStoryModeFullscreen) {
      return;
    }

    let unsubscribe: (() => void) | undefined;
    let fallbackPoll: ReturnType<typeof setInterval> | undefined;
    let stallAssist: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    let lastVerifyAt = 0;
    let lastServerApplyAt = 0;
    let receivedServerSnap = false;

    const verifyUserFromServer = async (uid: string, minGapMs = 0) => {
      if (!uid || cancelled || isReadQuotaBlocked()) return;
      const now = Date.now();
      if (minGapMs > 0 && now - lastVerifyAt < minGapMs) return;
      lastVerifyAt = now;
      try {
        const fresh = await getUserFresh(uid);
        if (!cancelled && fresh) {
          lastServerApplyAt = Date.now();
          upsertUserInCache(fresh);
          setCurrentUser(fresh);
          setIsLoading(false);
        }
      } catch {}
    };

    const startFallbackPolling = (uid: string) => {
      if (fallbackPoll || cancelled) return;
      fallbackPoll = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        if (isReadQuotaBlocked()) return;
        void verifyUserFromServer(uid, 40_000);
      }, 45_000);
    };

    const loadData = async () => {
      await initDb();
      const rawUserId = localStorage.getItem('currentUserId');
      const currentUserId = rawUserId && rawUserId !== 'undefined' && rawUserId !== 'null' ? rawUserId.trim() : '';
      if (currentUserId.length > 0) {
        const cachedUser = getCachedUserById(currentUserId);
        if (cachedUser) {
          setCurrentUser(cachedUser);
          setIsLoading(false);
        }

        // Only fall back to REST/getUserFresh if onSnapshot hasn't delivered a server snapshot within 4s
        stallAssist = setTimeout(() => {
          if (!cancelled && !receivedServerSnap) {
            void verifyUserFromServer(currentUserId, 15_000);
            startFallbackPolling(currentUserId);
          }
        }, 4000);

        // Subscribe to user document in real-time
        try {
          const userDocRef = doc(db, 'users', currentUserId);
          unsubscribe = onSnapshot(userDocRef, (docSnap) => {
            const isFromCache = Boolean(docSnap.metadata?.fromCache);
            if (!isFromCache) {
              receivedServerSnap = true;
              lastServerApplyAt = Date.now();
              if (fallbackPoll) {
                clearInterval(fallbackPoll);
                fallbackPoll = undefined;
              }
            } else if (lastServerApplyAt > 0) {
              // Never overwrite newer server/REST ban state with an older IndexedDB cached snapshot
              setIsLoading(false);
              return;
            }
            if (docSnap.exists()) {
              const userData = docSnap.data() as User;
              upsertUserInCache(userData);
              setCurrentUser(userData);
            } else if (!isFromCache) {
              setCurrentUser(null);
            }
            setIsLoading(false);
          }, (err) => {
            if (!handleWriteQuotaError(err, 'read')) {
              console.warn("User subscription warning:", err);
            }
            startFallbackPolling(currentUserId);
            const fallback = getCachedUserById(currentUserId);
            if (fallback) {
              setCurrentUser(fallback);
            }
            setIsLoading(false);
          });
        } catch (e) {
          console.warn("Failed to subscribe to user doc:", e);
          startFallbackPolling(currentUserId);
          setIsLoading(false);
        }
      } else {
        setIsLoading(false);
      }
    };
    
    loadData();

    const onReconnectOrFocus = () => {
      const rawUserId = localStorage.getItem('currentUserId');
      const uid = rawUserId && rawUserId !== 'undefined' && rawUserId !== 'null' ? rawUserId.trim() : '';
      if (!uid || isReadQuotaBlocked()) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      // Only manually poll if real-time listener has not synced from server recently
      if (!receivedServerSnap || Date.now() - lastServerApplyAt > 60_000) {
        void verifyUserFromServer(uid, 60_000);
      }
    };

    window.addEventListener('online', onReconnectOrFocus);
    document.addEventListener('visibilitychange', onReconnectOrFocus);

    return () => {
      cancelled = true;
      if (stallAssist) clearTimeout(stallAssist);
      if (fallbackPoll) clearInterval(fallbackPoll);
      window.removeEventListener('online', onReconnectOrFocus);
      document.removeEventListener('visibilitychange', onReconnectOrFocus);
      if (unsubscribe) unsubscribe();
    };
  }, [isStoryModeFullscreen]);

  const handleSetUser = (user: User | null) => {
    setCurrentUser(user);
    if (user && user.id && typeof user.id === 'string' && user.id.trim().length > 0 && user.id !== 'undefined') {
      upsertUserInCache(user);
      localStorage.setItem('currentUserId', user.id.trim());
    } else {
      localStorage.removeItem('currentUserId');
    }
  };

  const toggleTheme = () => {
    setTheme(prev => (prev === 'light' ? 'dark' : 'light'));
  };

  return (
    <StoreContext.Provider value={{ 
      currentUser, 
      setCurrentUser: handleSetUser, 
      theme, 
      toggleTheme, 
      qualityMode,
      setQualityMode,
      showQualityModal,
      setShowQualityModal,
      isLoading, 
      introPhase, 
      setIntroPhase, 
      showAuthModal, 
      setShowAuthModal,
      isGameActive,
      setIsGameActive,
      activeGameUrl,
      setActiveGameUrl,
      activeGameTitle,
      setActiveGameTitle,
      miniPlayerActive,
      setMiniPlayerActive,
      miniPlayerUrl,
      setMiniPlayerUrl,
      miniPlayerTitle,
      setMiniPlayerTitle,
      activeStory,
      setActiveStory,
      isCalling,
      setIsCalling,
      callData,
      setCallData,
      selectedCameraId,
      setSelectedCameraId,
      listenAlongHostId,
      setListenAlongHostId,
      panicMode,
      setPanicMode,
      togglePanicMode,
      panicKeyMode,
      setPanicKeyMode,
      isStoryModeFullscreen,
      setIsStoryModeFullscreen,
      isWindows11Covering,
      setIsWindows11Covering,
      privacyBlurAutoOnLeave,
      setPrivacyBlurAutoOnLeave,
      privacyBlurLocked,
      setPrivacyBlurLocked,
      togglePrivacyBlurLocked,
      isPrivacyBlurred,
      isDmPrivacyBlurred
    }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useAppStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useAppStore must be used within an AppProvider');
  return context;
}
