import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Home, Compass, PlusSquare, MessageSquare, User, Moon, Sun, LogIn, ShieldAlert, X, Bell, BellOff, Gamepad2, ShieldCheck, Shield, Volume2, ExternalLink, Camera, Info, Rocket, Sparkles, Check, Copy, Flame, AlertTriangle, Search, Users, UserCheck, Tv, Disc, Zap, RefreshCw, Sliders, Paperclip, MessageCircle, Lock, Eye, EyeOff, Command, BookOpen, Menu, Plus, LayoutGrid, CornerDownLeft, Smartphone, Monitor, Film, Play, Calendar, ChevronUp, ChevronDown, Folder, MoreVertical, HelpCircle, ClipboardCheck, GraduationCap, Archive, Settings, ArrowLeft } from 'lucide-react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { useAppStore } from '../store';
import { AuthModal } from './AuthModal';
import { MiniPlayer } from './MiniPlayer';
import { saveReports, getMessages, getUsers, getSuggestedUsers, getUser, getCachedUserById, getNotifications, markNotificationAsRead, subscribeToNotifications, saveGameData, getGameData, subscribeToIncomingCalls, subscribeToMessages, updateUser, updateUserActivity, updateUserGame, requestCentralProVerification, updateUserListeningState, subscribeToUserDoc, isQuotaBlocked, getCachedAppSettings, subscribeToAppSettings, GlobalAppSettings, isFirebasePartShutDown, FIREBASE_OUTAGE_MESSAGE } from '../lib/db';
import { playNotificationSound, isUserOnline } from '../lib/utils';
import { TradientInfoModal } from './TradientInfoModal';
import { HolographicBadge, CentralProBadge } from './UIPolish';
import { GAMES, APPS } from '../data/games';
import * as Types from '../types';

import AnnouncementBanner from './AnnouncementBanner';
import { BookmarkBanner } from './BookmarkBanner';
import { IncomingCallModal } from './IncomingCallModal';

import { VerificationModal } from './VerificationModal';
import { GlobalMusicBubble } from './GlobalMusicBubble';

export const LiveBroadcastIcon = ({ size = 22, className = '' }: { size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="2" fill="currentColor" />
    <path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14" />
  </svg>
);

export function Layout({ children }: { children: React.ReactNode }) {
  const { 
    currentUser, 
    setCurrentUser,
    theme, 
    toggleTheme, 
    introPhase, 
    showAuthModal, 
    setShowAuthModal, 
    isGameActive, 
    setIsGameActive,
    activeGameTitle,
    setActiveGameTitle,
    activeGameUrl,
    setActiveGameUrl,
    miniPlayerActive,
    setMiniPlayerActive,
    setMiniPlayerTitle,
    listenAlongHostId,
    setListenAlongHostId,
    qualityMode,
    setQualityMode,
    showQualityModal,
    setShowQualityModal,
    panicMode,
    setPanicMode,
    togglePanicMode,
    panicKeyMode,
    setPanicKeyMode,
    isStoryModeFullscreen,
    setIsStoryModeFullscreen,
    setIsWindows11Covering,
    privacyBlurAutoOnLeave,
    setPrivacyBlurAutoOnLeave,
    privacyBlurLocked,
    setPrivacyBlurLocked,
    togglePrivacyBlurLocked
  } = useAppStore();
  const [showCommandSearch, setShowCommandSearch] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [showCentralProModal, setShowCentralProModal] = useState(false);
  const [supportMessage, setSupportMessage] = useState('');
  const [supportType, setSupportType] = useState<'support' | 'bug' | null>(null);
  const [supportMediaUrl, setSupportMediaUrl] = useState('');
  const [supportMediaType, setSupportMediaType] = useState<'image' | 'video' | undefined>(undefined);
  const [supportUploading, setSupportUploading] = useState(false);
  const [supportMediaError, setSupportMediaError] = useState<string | null>(null);
  const [supportSent, setSupportSent] = useState(false);
  const [messageToast, setMessageToast] = useState<{username: string; avatarUrl: string; handle: string} | null>(null);
  const [intercomToast, setIntercomToast] = useState<{
    id: string;
    reportId: string;
    staffName: string;
    staffAvatar?: string;
    message: string;
  } | null>(null);
  const [rewardToast, setRewardToast] = useState<{
    id: string;
    message: string;
    fromUserHandle: string;
    fromUserAvatar?: string;
    isImportant?: boolean;
    actionButton?: { text: string; action: string };
  } | null>(null);
  const [showTradientInfo, setShowTradientInfo] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeIncomingCall, setActiveIncomingCall] = useState<Types.Call | null>(null);
  const knownMessageIds = useRef<Set<string>>(new Set());
  const knownCallIds = useRef<Set<string>>(new Set());
  const location = useLocation();
  const navigate = useNavigate();
  const isIntro = location.pathname === '/' && introPhase !== 'done';
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestedUsers, setSuggestedUsers] = useState<Types.User[]>([]);
  const [dndEnabled, setDndEnabled] = useState<boolean>(() => localStorage.getItem('ct_dnd_enabled') === 'true');
  const [listenAlongHost, setListenAlongHost] = useState<Types.User | null>(null);
  const [globalAppSettings, setGlobalAppSettings] = useState<GlobalAppSettings | null>(() => getCachedAppSettings());
  const [shutdownUnlockKey, setShutdownUnlockKey] = useState<string>(() => {
    try {
      return sessionStorage.getItem('ct_shutdown_unlock_key') || '';
    } catch {
      return '';
    }
  });
  const [showUpdateLogModal, setShowUpdateLogModal] = useState(false);
  const [updateLogSessionDismissed, setUpdateLogSessionDismissed] = useState(false);
  const [win11StaffBypass, setWin11StaffBypass] = useState(false);
  const [win11MenuOpen, setWin11MenuOpen] = useState(false);
  const win11MenuRef = useRef<HTMLDivElement | null>(null);
  const [teacherDetectorEnabled, setTeacherDetectorEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ct_teacher_detector_enabled') !== 'false';
    } catch {
      return true;
    }
  });
  const [teacherExtensionGuard, setTeacherExtensionGuard] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ct_teacher_ext_guard') !== 'false';
    } catch {
      return true;
    }
  });
  const [teacherFocusGuard, setTeacherFocusGuard] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ct_teacher_focus_guard') !== 'false';
    } catch {
      return true;
    }
  });
  const [teacherCameraGuard, setTeacherCameraGuard] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ct_teacher_camera_guard') === 'true';
    } catch {
      return false;
    }
  });
  const [teacherCameraError, setTeacherCameraError] = useState<string | null>(null);
  const [teacherLeakPhase, setTeacherLeakPhase] = useState<'idle' | 'zooming'>('idle');
  const [teacherLeakReason, setTeacherLeakReason] = useState<string | null>(null);
  const [showSecurityShieldModal, setShowSecurityShieldModal] = useState(false);
  const [shakeShieldEnabled, setShakeShieldEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ct_shake_shield_enabled') !== 'false';
    } catch {
      return true;
    }
  });
  const [shakePermissionStatus, setShakePermissionStatus] = useState<'ready' | 'needs_prompt' | 'denied'>(() => {
    if (typeof window !== 'undefined' && typeof (window as any).DeviceMotionEvent?.requestPermission === 'function') {
      return 'needs_prompt';
    }
    return 'ready';
  });
  const [tabCloakPreset, setTabCloakPreset] = useState<'default' | 'classroom' | 'docs' | 'drive' | 'canvas' | 'khan'>(() => {
    try {
      const saved = localStorage.getItem('ct_tab_cloak_preset');
      if (saved === 'classroom' || saved === 'docs' || saved === 'drive' || saved === 'canvas' || saved === 'khan') {
        return saved;
      }
    } catch {}
    return 'default';
  });
  const [tabAutoCloakOnLeave, setTabAutoCloakOnLeave] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ct_tab_auto_cloak') !== 'false';
    } catch {
      return true;
    }
  });
  const [isTabHiddenOrBlurred, setIsTabHiddenOrBlurred] = useState<boolean>(false);
  const teacherCooldownUntilRef = useRef<number>(0);
  const teacherRedirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const teacherRedirectLinkRef = useRef<HTMLAnchorElement | null>(null);
  const wasAuraPlayingBeforePanicRef = useRef<boolean>(false);
  const triggerTeacherLeakRef = useRef<(reason: string) => void>(() => {});
  const dndRef = useRef(dndEnabled);
  const soundRef = useRef<string>(currentUser?.notificationSound || localStorage.getItem('ct_notif_sound') || 'chime');

  const isStaffOrOwner = currentUser?.role === 'staff' || currentUser?.role === 'owner';
  const isWindows11GlobalActive = Boolean(globalAppSettings?.windows11Mode);
  const showWindows11Screen =
    !isStoryModeFullscreen &&
    isWindows11GlobalActive &&
    !(isStaffOrOwner && win11StaffBypass);

  useEffect(() => {
    if (isStoryModeFullscreen) return;
    const unsub = subscribeToAppSettings((settings) => {
      setGlobalAppSettings(settings);
    });
    return () => unsub();
  }, [isStoryModeFullscreen]);

  useEffect(() => {
    const activeDnd = currentUser?.dndEnabled !== undefined ? currentUser.dndEnabled : (localStorage.getItem('ct_dnd_enabled') === 'true');
    setDndEnabled(activeDnd);
    dndRef.current = activeDnd;
    soundRef.current = currentUser?.notificationSound || localStorage.getItem('ct_notif_sound') || 'chime';
  }, [currentUser?.dndEnabled, currentUser?.notificationSound]);

  const handleToggleDnd = async () => {
    const next = !dndEnabled;
    setDndEnabled(next);
    dndRef.current = next;
    localStorage.setItem('ct_dnd_enabled', String(next));
    if (next) {
      setMessageToast(null);
      setRewardToast(null);
      setIntercomToast(null);
    }
    if (currentUser) {
      setCurrentUser({ ...currentUser, dndEnabled: next });
      try {
        await updateUser(currentUser.id, { dndEnabled: next });
      } catch {}
    }
  };

  useEffect(() => {
    if (isStoryModeFullscreen || showWindows11Screen || suggestedUsers.length > 0) return;
    getSuggestedUsers(4).then(users => {
      setSuggestedUsers(users);
    }).catch(() => {});
  }, [isStoryModeFullscreen, showWindows11Screen, suggestedUsers.length]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/explore?q=${encodeURIComponent(searchQuery.trim())}`);
    } else {
      navigate('/explore');
    }
  };

  useEffect(() => {
    if (!currentUser || showWindows11Screen) return;

    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }

    const unsubscribe = subscribeToMessages(async (messages) => {
      const incoming = messages.filter(message => message.toUserId === currentUser.id);
      const unread = incoming.filter(m => !m.read).length;
      setUnreadCount(unread);

      const freshUnread = incoming.filter(m => !m.read && !knownMessageIds.current.has(m.id));
      for (const m of freshUnread) {
        knownMessageIds.current.add(m.id);
        if (dndRef.current) continue;
        const sender = getCachedUserById(m.fromUserId) || (await getUser(m.fromUserId));
        if (sender) {
          setMessageToast({username: sender.username, avatarUrl: sender.avatarUrl, handle: sender.handle});
          playNotificationSound(soundRef.current);
          if ('Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(`${sender.username} sent you a message`, {
                body: m.content || 'New message received',
                icon: sender.avatarUrl,
                tag: `msg_${m.id}`
              });
            } catch (err) {}
          }
        }
      }
      incoming.forEach(message => knownMessageIds.current.add(message.id));
    }, currentUser.id);

    return () => unsubscribe();
  }, [currentUser?.id, showWindows11Screen]);

  // Track account owner interactions so online status stays accurate without multi-minute lag
  const lastActivityWriteRef = useRef<number>(0);
  const latestInteractionRef = useRef<{ at: number; action: string }>({ at: 0, action: 'Browsing' });
  useEffect(() => {
    if (!currentUser?.id || isStoryModeFullscreen || showWindows11Screen) return;
    const uid = currentUser.id;
    const storageKey = `ct_last_active_write_${uid}`;
    try {
      const prevWrite = Number(localStorage.getItem(storageKey) || '0');
      if (Number.isFinite(prevWrite) && prevWrite > 0) {
        lastActivityWriteRef.current = prevWrite;
      }
    } catch {}

    const getRouteLabel = (path: string) => {
      if (path === '/') return 'For You Feed';
      if (path.startsWith('/friends')) return 'Friends';
      if (path.startsWith('/teacher-tools')) return 'Teacher Bypass/Tools';
      if (path.startsWith('/explore')) return 'Explore';
      if (path.startsWith('/live')) return 'Live';
      if (path.startsWith('/messages')) return 'Messages';
      if (path.startsWith('/games-apps')) return 'Games';
      if (path.startsWith('/apps')) return 'Apps';
      if (path.startsWith('/dmca')) return 'DMCA Page';
      if (path.startsWith('/admin')) return 'Moderation Panel';
      if (path.startsWith('/upload')) return 'Upload';
      if (path.startsWith('/profile') || path.startsWith('/@')) return 'Profile';
      return 'Browsing GalaxyTok';
    };

    const flushActivity = (actionLabel: string, minIntervalMs = 25_000) => {
      const now = Date.now();
      latestInteractionRef.current = { at: now, action: actionLabel };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (now - lastActivityWriteRef.current < minIntervalMs) return;
      lastActivityWriteRef.current = now;
      try {
        localStorage.setItem(storageKey, String(now));
      } catch {}
      void updateUserActivity(uid, now, actionLabel);
    };

    const routeAction = getRouteLabel(location.pathname);
    flushActivity(routeAction, 10_000);

    const onUserInteract = () => {
      const now = Date.now();
      const label = getRouteLabel(location.pathname);
      latestInteractionRef.current = { at: now, action: label };
      flushActivity(label, 25_000);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        flushActivity(getRouteLabel(location.pathname), 10_000);
      } else if (document.visibilityState === 'hidden' && latestInteractionRef.current.at > 0) {
        if (Date.now() - lastActivityWriteRef.current >= 15_000) {
          flushActivity(latestInteractionRef.current.action, 15_000);
        }
      }
    };

    const heartbeat = setInterval(() => {
      if (document.visibilityState === 'visible') {
        flushActivity(getRouteLabel(location.pathname), 25_000);
      }
    }, 25_000);

    window.addEventListener('pointerdown', onUserInteract, { passive: true });
    window.addEventListener('keydown', onUserInteract, { passive: true });
    window.addEventListener('touchstart', onUserInteract, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(heartbeat);
      window.removeEventListener('pointerdown', onUserInteract);
      window.removeEventListener('keydown', onUserInteract);
      window.removeEventListener('touchstart', onUserInteract);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [currentUser?.id, location.pathname, isStoryModeFullscreen, showWindows11Screen]);

  useEffect(() => {
    if (!currentUser || isStoryModeFullscreen || showWindows11Screen) {
      setActiveIncomingCall(null);
      return;
    }

    const unsubscribe = subscribeToNotifications(currentUser.id, async (allUnreadNotifs) => {

      // Handle Tradient Rewards
      const pendingRewards = allUnreadNotifs.filter(n => n.type === 'tradient_reward' && !n.read);
      if (pendingRewards.length > 0 && !dndRef.current) {
        const latest = pendingRewards.sort((a, b) => b.timestamp - a.timestamp)[0];
        const sessionKey = `ct_shown_reward_${latest.id}`;
        if (!sessionStorage.getItem(sessionKey)) {
          sessionStorage.setItem(sessionKey, 'true');
          const author = getCachedUserById(latest.fromUserId) || (await getUser(latest.fromUserId));
          setRewardToast({
            id: latest.id,
            message: latest.message || '',
            fromUserHandle: author?.handle || 'eyeshd',
            fromUserAvatar: author?.avatarUrl,
            isImportant: latest.isImportant,
            actionButton: latest.actionButton
          });
          playNotificationSound(soundRef.current);

          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('🎉 Tradient Reward!', {
              body: latest.message || 'You earned the Tradient Badge!',
              icon: author?.avatarUrl
            });
          }
        }
      }

      // Handle Staff Intercom DM notifications
      const pendingIntercom = allUnreadNotifs.filter(n => n.type === 'intercom' && n.reportId && !n.read);
      if (pendingIntercom.length > 0 && !dndRef.current) {
        const latest = pendingIntercom.sort((a, b) => b.timestamp - a.timestamp)[0];
        const sessionKey = `ct_shown_intercom_${latest.id}`;
        if (!sessionStorage.getItem(sessionKey)) {
          sessionStorage.setItem(sessionKey, 'true');
          const staff = getCachedUserById(latest.fromUserId) || (await getUser(latest.fromUserId));
          setIntercomToast({
            id: latest.id,
            reportId: latest.reportId!,
            staffName: staff?.username || 'Staff Team',
            staffAvatar: staff?.avatarUrl,
            message: latest.message || 'Staff opened an Intercom DM with you.'
          });
          playNotificationSound(soundRef.current);

          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('🛡️ Staff Intercom DM', {
              body: latest.message || 'Staff wants to speak with you about your report.',
              icon: staff?.avatarUrl
            });
          }
        }
      }
    });

    const unsubCalls = currentUser ? subscribeToIncomingCalls(currentUser.id, async (calls) => {
      if (calls.length > 0) {
        const call = calls[0];
        setActiveIncomingCall(call);

        if (!knownCallIds.current.has(call.id) && call.status === 'offering') {
          knownCallIds.current.add(call.id);
          const caller = getCachedUserById(call.callerId) || (await getUser(call.callerId));
          const callerName = caller?.username || 'Someone';

          if ('Notification' in window && Notification.permission === 'granted') {
            try {
              const notif = new Notification(`${callerName} is calling you!`, {
                body: 'Incoming call on GalaxyTok. Click to answer.',
                icon: caller?.avatarUrl,
                tag: `call_${call.id}`
              });
              notif.onclick = () => {
                window.focus();
                notif.close();
              };
            } catch (err) {}
          }
        }
      } else {
        setActiveIncomingCall(null);
      }
    }) : () => {};

    return () => {
      unsubscribe();
      unsubCalls();
    };
  }, [currentUser?.id, isStoryModeFullscreen, showWindows11Screen]);

  useEffect(() => {
    if (isStoryModeFullscreen || showWindows11Screen) return;
    const handleMessage = async (event: MessageEvent) => {
      // Basic validation for type
      if (!event.data || typeof event.data !== 'object') return;
      const { type, gameId, data, requestId } = event.data;
      
      if (type === 'SAVE_GAME_DATA' && currentUser) {
        await saveGameData(currentUser.id, gameId, data);
      } else if (type === 'LOAD_GAME_DATA') {
        const savedData = currentUser ? await getGameData(currentUser.id, gameId) : {};
        event.source?.postMessage({
          type: 'LOAD_GAME_DATA_RESPONSE',
          requestId,
          data: savedData || {}
        }, { targetOrigin: '*' } as any);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [currentUser?.id, isStoryModeFullscreen, showWindows11Screen]);

  // Sync current user's GalaxyMusic state to Firestore efficiently (no per-second write spam)
  const lastSyncedListeningRef = useRef<{
    title: string;
    streamUrl: string;
    isPlaying: boolean;
    currentTime: number;
    syncedAt: number;
    trackSeq: number;
  } | null>(null);

  useEffect(() => {
    if (!currentUser || isStoryModeFullscreen || showWindows11Screen) return;

    const syncLocalTrackToFirestore = async () => {
      if (isQuotaBlocked()) return;
      if (currentUser.showActivityStatus === false || currentUser.isGhostMode) {
        if (lastSyncedListeningRef.current !== null) {
          lastSyncedListeningRef.current = null;
          await updateUserListeningState(currentUser.id, null);
        }
        return;
      }

      const raw = localStorage.getItem('aura_current_track');
      if (!raw) {
        if (lastSyncedListeningRef.current !== null) {
          lastSyncedListeningRef.current = null;
          await updateUserListeningState(currentUser.id, null);
        }
        return;
      }

      try {
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.title) return;
        const now = Date.now();
        const trackUpdatedAt = parsed.updatedAt || now;
        const isStalePaused = !parsed.isPlaying && (now - trackUpdatedAt > 45000);
        if (isStalePaused) {
          if (lastSyncedListeningRef.current !== null) {
            lastSyncedListeningRef.current = null;
            await updateUserListeningState(currentUser.id, null);
          }
          return;
        }

        const prev = lastSyncedListeningRef.current;
        const trackChanged = !prev || prev.title !== parsed.title || prev.streamUrl !== (parsed.streamUrl || '');
        const playToggled = !prev || prev.isPlaying !== Boolean(parsed.isPlaying);
        const expectedTime = prev
          ? (prev.isPlaying ? prev.currentTime + (now - prev.syncedAt) / 1000 : prev.currentTime)
          : 0;
        const scrubbed = prev ? Math.abs((parsed.currentTime || 0) - expectedTime) > 3.5 : false;
        const heartbeatDue = !prev || (!(typeof document !== 'undefined' && document.hidden) && Boolean(parsed.isPlaying) && now - prev.syncedAt > 60000);

        if (trackChanged || playToggled || scrubbed || heartbeatDue) {
          const nextSeq = trackChanged ? ((prev?.trackSeq || 0) + 1) : (prev?.trackSeq || 1);
          const payload = {
            title: parsed.title,
            artist: parsed.artist || 'Unknown Artist',
            artwork: parsed.artwork || '',
            streamUrl: parsed.streamUrl || '',
            isPlaying: Boolean(parsed.isPlaying),
            currentTime: Number(parsed.currentTime) || 0,
            duration: Number(parsed.duration) || 0,
            updatedAt: now,
            trackSeq: nextSeq
          };
          lastSyncedListeningRef.current = {
            title: payload.title,
            streamUrl: payload.streamUrl,
            isPlaying: payload.isPlaying,
            currentTime: payload.currentTime,
            syncedAt: now,
            trackSeq: nextSeq
          };
          await updateUserListeningState(currentUser.id, payload);
        }
      } catch {}
    };

    let lastMusicMsgJson = '';
    let musicSyncTimer: ReturnType<typeof setTimeout> | null = null;
    const handleMusicMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'CENTRALMUSIC_TRACK_STATE' && event.data.payload) {
        const payload = event.data.payload;
        if (musicSyncTimer) clearTimeout(musicSyncTimer);
        musicSyncTimer = setTimeout(() => {
          try {
            const nextJson = JSON.stringify(payload);
            if (nextJson !== lastMusicMsgJson) {
              lastMusicMsgJson = nextJson;
              localStorage.setItem('aura_current_track', nextJson);
            }
          } catch {}
          void syncLocalTrackToFirestore();
        }, 0);
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'aura_current_track') {
        setTimeout(() => { void syncLocalTrackToFirestore(); }, 0);
      }
    };

    const runMusicSync = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (!localStorage.getItem('aura_current_track')) return;
      void syncLocalTrackToFirestore();
    };

    window.addEventListener('message', handleMusicMessage);
    window.addEventListener('storage', handleStorage);
    runMusicSync();
    const interval = setInterval(runMusicSync, 15_000);
    return () => {
      if (musicSyncTimer) clearTimeout(musicSyncTimer);
      window.removeEventListener('message', handleMusicMessage);
      window.removeEventListener('storage', handleStorage);
      clearInterval(interval);
    };
  }, [currentUser?.id, currentUser?.showActivityStatus, currentUser?.isGhostMode, isStoryModeFullscreen, showWindows11Screen]);

  // Listen Along synchronization when following a host's GalaxyMusic session
  const lastHostSyncSigRef = useRef<string>('');
  useEffect(() => {
    if (!listenAlongHostId || isStoryModeFullscreen || showWindows11Screen) {
      if (!listenAlongHostId) {
        setListenAlongHost(null);
        lastHostSyncSigRef.current = '';
      }
      return;
    }

    const unsub = subscribeToUserDoc(listenAlongHostId, (hostUser) => {
      setListenAlongHost(hostUser);
      const ls = hostUser?.listeningState;
      if (!ls || !ls.title || !ls.streamUrl) return;
      const sig = `${ls.title}|${ls.streamUrl}|${ls.isPlaying}|${ls.updatedAt}|${ls.trackSeq || 0}`;
      if (sig === lastHostSyncSigRef.current) return;
      lastHostSyncSigRef.current = sig;

      const syncPayload = {
        ...ls,
        hostHandle: hostUser?.handle || 'friend',
        syncedAt: Date.now()
      };
      try {
        localStorage.setItem('aura_listen_along_target', JSON.stringify(syncPayload));
        localStorage.setItem('aura_player_command', JSON.stringify({
          action: 'syncTrack',
          ...syncPayload,
          timestamp: Date.now()
        }));
      } catch {}

      const iframe = document.getElementById('game-iframe') as HTMLIFrameElement | null;
      if (iframe && iframe.contentWindow) {
        iframe.contentWindow.postMessage({ type: 'CENTRALMUSIC_SYNC', payload: syncPayload }, '*');
      }
    });

    return () => unsub();
  }, [listenAlongHostId, isStoryModeFullscreen, showWindows11Screen]);

  const handleSupportMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSupportMediaError(null);
    setSupportUploading(true);
    try {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) {
        setSupportMediaError('Please select an image or video file.');
        return;
      }
      if (isImage) {
        const reader = new FileReader();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read image'));
          reader.readAsDataURL(file);
        });
        const { compressImage } = await import('../lib/imageUtils');
        let compressed = await compressImage(dataUrl, 900, 900, 0.65);
        if (compressed.length > 650_000) {
          compressed = await compressImage(compressed, 640, 640, 0.45);
        }
        setSupportMediaUrl(compressed);
        setSupportMediaType('image');
      } else {
        if (file.size > 15 * 1024 * 1024) {
          setSupportMediaError('Video must be 15MB or smaller.');
          return;
        }
        if (file.size <= 650_000) {
          const reader = new FileReader();
          const dataUrl = await new Promise<string>((resolve, reject) => {
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Failed to read video'));
            reader.readAsDataURL(file);
          });
          setSupportMediaUrl(dataUrl);
          setSupportMediaType('video');
        } else {
          const formData = new FormData();
          formData.append('file', file);
          formData.append('upload_preset', 'centraltok');
          const res = await fetch('https://api.cloudinary.com/v1_1/dzpocbcl/auto/upload', { method: 'POST', body: formData });
          if (res.ok) {
            const data = await res.json();
            if (data?.secure_url) {
              setSupportMediaUrl(data.secure_url);
              setSupportMediaType('video');
              return;
            }
          }
          setSupportMediaError('Video too large to attach. Try a shorter clip or screenshot.');
        }
      }
    } catch {
      setSupportMediaError('Could not process attachment. Try a smaller file.');
    } finally {
      setSupportUploading(false);
    }
  };

  const handleSupportSubmit = async () => {
    if (!supportMessage.trim()) return;
    if (isFirebasePartShutDown(globalAppSettings, 'support_reports')) {
      setSupportMediaError(FIREBASE_OUTAGE_MESSAGE);
      return;
    }
    const { addReport } = await import('../lib/db');
    await addReport({
      videoId: 'general_support',
      reporterId: currentUser?.id || 'anonymous',
      reason: `${supportType === 'bug' ? 'Bug/Issue' : 'Support'}: ${supportMessage}`,
      timestamp: Date.now(),
      status: 'pending',
      category: supportType || 'support',
      ...(supportMediaUrl ? { mediaUrl: supportMediaUrl, mediaType: supportMediaType } : {})
    });
    setSupportSent(true);
    setTimeout(() => {
      setShowSupportModal(false);
      setSupportSent(false);
      setSupportMessage('');
      setSupportType(null);
      setSupportMediaUrl('');
      setSupportMediaType(undefined);
      setSupportMediaError(null);
    }, 2000);
  };

  const navItems: { icon: any; label: string; path: string; badge?: string }[] = [
    { icon: Home, label: 'For You', path: '/' },
    { icon: Users, label: 'Following', path: '/?feed=following' },
    { icon: UserCheck, label: 'Friends', path: '/friends' },
    { icon: Compass, label: 'Explore', path: '/explore' },
    { icon: MessageSquare, label: 'Messages', path: '/messages' },
    { icon: User, label: 'Profile', path: currentUser ? `/profile/${currentUser.handle}` : '#' },
    { icon: Gamepad2, label: 'Games', path: '/games-apps' },
  ];

  if (currentUser?.role === 'staff' || currentUser?.role === 'owner') {
    navItems.push({ icon: ShieldAlert, label: 'Moderation', path: '/admin' });
  }

  const isSidebarItemActive = (itemPath: string) => {
    const params = new URLSearchParams(location.search);
    const activeFeed = params.get('feed');
    if (itemPath === '/') {
      return location.pathname === '/' && activeFeed !== 'following' && activeFeed !== 'friends';
    }
    if (itemPath === '/?feed=following') {
      return location.pathname === '/' && activeFeed === 'following';
    }
    if (itemPath === '/friends') {
      return location.pathname === '/friends' || (location.pathname === '/' && activeFeed === 'friends');
    }
    return location.pathname === itemPath;
  };

  useEffect(() => {
    const onOpenShield = () => setShowSecurityShieldModal(true);
    const onTriggerLeak = () => triggerTeacherLeakRef.current('Teacher Bypass/Tools Live Preview');
    const onActivateBoss = () => {
      setShowCommandSearch(false);
      setShowSecurityShieldModal(false);
      setPanicMode(true);
    };
    window.addEventListener('galaxytok:open-security-shield', onOpenShield);
    window.addEventListener('galaxytok:trigger-teacher-leak', onTriggerLeak);
    window.addEventListener('galaxytok:activate-boss-key', onActivateBoss);
    return () => {
      window.removeEventListener('galaxytok:open-security-shield', onOpenShield);
      window.removeEventListener('galaxytok:trigger-teacher-leak', onTriggerLeak);
      window.removeEventListener('galaxytok:activate-boss-key', onActivateBoss);
    };
  }, [setPanicMode]);

  const handleNavClick = (e: React.MouseEvent, path: string) => {
    if (path === '#' || (['/messages', '/upload'].includes(path) && !currentUser)) {
      e.preventDefault();
      setShowAuthModal(true);
      return;
    }
    if ((path === '/apps' || path === '/games-apps') && isGameActive && location.pathname !== path) {
      setIsGameActive(false);
      setActiveGameUrl('');
      setActiveGameTitle(null);
    }
  };

  useEffect(() => {
    setIsWindows11Covering(showWindows11Screen);
    return () => setIsWindows11Covering(false);
  }, [showWindows11Screen, setIsWindows11Covering]);

  useEffect(() => {
    if (!showWindows11Screen) return;
    setShowCommandSearch(false);
    setShowSupportModal(false);
    setShowVerificationModal(false);
    setShowCentralProModal(false);
    setShowQualityModal(false);
    setShowUpdateLogModal(false);
    setMessageToast(null);
    setIntercomToast(null);
    setRewardToast(null);
    setActiveIncomingCall(null);
    setShowSecurityShieldModal(false);
    setTeacherLeakPhase('idle');
    if (teacherRedirectTimerRef.current) {
      clearTimeout(teacherRedirectTimerRef.current);
      teacherRedirectTimerRef.current = null;
    }
    if (panicMode) setPanicMode(false);
    try {
      localStorage.setItem('aura_player_command', JSON.stringify({ action: 'pause', timestamp: Date.now() }));
    } catch {}
    document.querySelectorAll('audio, video').forEach((node) => {
      try {
        (node as HTMLMediaElement).pause();
      } catch {}
    });
  }, [showWindows11Screen]);

  useEffect(() => {
    if (!isWindows11GlobalActive || !isStaffOrOwner) {
      setWin11StaffBypass(false);
      setWin11MenuOpen(false);
    }
  }, [isWindows11GlobalActive, isStaffOrOwner]);

  useEffect(() => {
    if (!win11MenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (win11MenuRef.current && !win11MenuRef.current.contains(e.target as Node)) {
        setWin11MenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWin11MenuOpen(false);
    };
    const handleWindowBlur = () => {
      setWin11MenuOpen(false);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleEscape);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleEscape);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [win11MenuOpen]);

  const shutdownMode = globalAppSettings?.siteShutdownMode || 'off';
  const shutdownPin = globalAppSettings?.siteShutdownPin || '';
  const shutdownStamp = globalAppSettings?.siteShutdownAt || 0;
  const expectedUnlockToken = `${shutdownPin}::${shutdownStamp}`;
  const isInvitedUnlocked =
    shutdownMode === 'invited' &&
    Boolean(shutdownPin) &&
    shutdownUnlockKey === expectedUnlockToken;
  const isOwnerAdminBypass =
    currentUser?.role === 'owner' && location.pathname.startsWith('/admin');
  const showSiteShutdown =
    !isStoryModeFullscreen &&
    !showWindows11Screen &&
    (shutdownMode === 'invited' || shutdownMode === 'full') &&
    !isInvitedUnlocked &&
    !isOwnerAdminBypass;

  useEffect(() => {
    if (isIntro || showSiteShutdown || showWindows11Screen || isGameActive || isStoryModeFullscreen || updateLogSessionDismissed) {
      return;
    }
    try {
      const hiddenDate = localStorage.getItem(UPDATE_LOG_STORAGE_KEY);
      if (hiddenDate === getLocalUpdateDayKey()) {
        return;
      }
    } catch {}

    const timer = setTimeout(() => {
      setShowUpdateLogModal(true);
    }, 220);
    return () => clearTimeout(timer);
  }, [isIntro, showSiteShutdown, showWindows11Screen, isGameActive, isStoryModeFullscreen, updateLogSessionDismissed]);

  // Global Boss Key (` or Tab) & Command Search (Ctrl+K / /) keyboard shortcuts
  useEffect(() => {
    if (isStoryModeFullscreen || showWindows11Screen) return;
    const isTypingElement = (el: Element | null): boolean => {
      if (!el) return false;
      const tag = el.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (tag === 'INPUT') {
        const inputType = ((el as HTMLInputElement).type || '').toLowerCase();
        return inputType !== 'range' && inputType !== 'button' && inputType !== 'checkbox';
      }
      return Boolean((el as HTMLElement).isContentEditable);
    };

    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      const targetEl = (e.target as Element | null) || document.activeElement;
      const typing = isTypingElement(targetEl);

      // Command Search: Ctrl+K / Cmd+K or '/' when outside inputs & games
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (panicMode) return;
        e.preventDefault();
        setShowCommandSearch((prev) => !prev);
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === '/' && !typing && !isGameActive && !panicMode) {
        e.preventDefault();
        setShowCommandSearch(true);
        return;
      }

      // Privacy Blur Hotkey (Alt + B or Ctrl + Shift + B)
      if (((e.altKey && !e.ctrlKey && !e.metaKey) || (e.ctrlKey && e.shiftKey)) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        e.stopPropagation();
        togglePrivacyBlurLocked();
        return;
      }

      // Instant Teacher Leak manual hotkey (Shift + ~)
      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'Backquote' || e.key === '~')) {
        if (typing && !panicMode) return;
        e.preventDefault();
        e.stopPropagation();
        setShowCommandSearch(false);
        setShowSecurityShieldModal(false);
        triggerTeacherLeakRef.current('Manual Teacher Leak hotkey (Shift + ~)');
        return;
      }

      // Quick Panic / Boss Key (` or Tab)
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        const isBackquote = e.code === 'Backquote' || e.key === '`';
        const isTab = e.key === 'Tab' || e.code === 'Tab';
        const allowBackquote = panicKeyMode === 'both' || panicKeyMode === 'backquote';
        const allowTab = panicKeyMode === 'both' || panicKeyMode === 'tab';

        if ((isBackquote && allowBackquote) || (isTab && allowTab)) {
          if (typing && !panicMode) return;
          e.preventDefault();
          e.stopPropagation();
          setShowCommandSearch(false);
          if (panicMode) {
            teacherCooldownUntilRef.current = Date.now() + 5000;
            setTeacherLeakPhase('idle');
            setPanicMode(false);
          } else {
            togglePanicMode();
          }
        }
      }
    };

    window.addEventListener('keydown', handleGlobalShortcuts, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleGlobalShortcuts, { capture: true });
    };
  }, [panicMode, panicKeyMode, isGameActive, isStoryModeFullscreen, showWindows11Screen, setPanicMode, togglePanicMode, togglePrivacyBlurLocked]);

  const triggerTeacherLeak = (reason: string) => {
    if (showWindows11Screen || isStoryModeFullscreen || showSiteShutdown || teacherLeakPhase !== 'idle') {
      return;
    }
    if (Date.now() < teacherCooldownUntilRef.current && !reason.startsWith('Manual') && !reason.startsWith('Test')) {
      return;
    }

    setShowCommandSearch(false);
    setShowSecurityShieldModal(false);
    try {
      sessionStorage.setItem('ct_teacher_leak_waiting', '1');
    } catch {}
    setPanicMode(true);
    setTeacherLeakReason(reason);
    setTeacherLeakPhase('zooming');

    if (teacherRedirectTimerRef.current) {
      clearTimeout(teacherRedirectTimerRef.current);
    }
    teacherRedirectTimerRef.current = setTimeout(() => {
      teacherRedirectTimerRef.current = null;
      try {
        teacherRedirectLinkRef.current?.click();
      } catch {}
      setTeacherLeakPhase('idle');
    }, 2000);
  };
  triggerTeacherLeakRef.current = triggerTeacherLeak;

  useEffect(() => {
    return () => {
      if (teacherRedirectTimerRef.current) {
        clearTimeout(teacherRedirectTimerRef.current);
      }
    };
  }, []);

  const handleReturnFromClassroom = () => {
    teacherCooldownUntilRef.current = Date.now() + 5000;
    if (teacherRedirectTimerRef.current) {
      clearTimeout(teacherRedirectTimerRef.current);
      teacherRedirectTimerRef.current = null;
    }
    setTeacherLeakPhase('idle');
    setTeacherLeakReason(null);
    setPanicMode(false);
  };

  // Background Auto Teacher Leak Detector (DOM overlay injection, focus-steal/resize lock, optional camera guard)
  useEffect(() => {
    const detectorActive =
      teacherDetectorEnabled &&
      !showWindows11Screen &&
      !isStoryModeFullscreen &&
      !showSiteShutdown &&
      !panicMode &&
      teacherLeakPhase === 'idle' &&
      !isIntro;

    if (!detectorActive) return;

    const MONITOR_SIGNATURE = /goguardian|securly|lightspeed|hapara|lanschool|blocksi|dyknow|gaggle|imperio|netop|classroomspy|relay-agent|screen-?lock|teacher-?lock|teacher-?view/i;
    const cleanups: Array<() => void> = [];

    if (teacherExtensionGuard) {
      const checkSuspiciousElement = (el: Element): string | null => {
        if (!(el instanceof HTMLElement)) return null;
        if (el.closest('#root') || el.hasAttribute('data-galaxytok-ui')) return null;

        const attrBlob = [
          el.id || '',
          typeof el.className === 'string' ? el.className : '',
          el.getAttribute('src') || '',
          el.getAttribute('data-extension') || '',
          el.getAttribute('title') || '',
          el.getAttribute('aria-label') || '',
        ].join(' ');

        if (MONITOR_SIGNATURE.test(attrBlob)) {
          return 'Classroom monitor overlay detected';
        }

        try {
          const style = window.getComputedStyle(el);
          const zIdx = parseInt(style.zIndex || '0', 10);
          const rect = el.getBoundingClientRect();
          const coversScreen =
            style.position === 'fixed' &&
            rect.width >= window.innerWidth * 0.72 &&
            rect.height >= window.innerHeight * 0.72 &&
            zIdx >= 9999;
          if (coversScreen) {
            return 'External full-screen lock overlay detected';
          }
        } catch {}

        return null;
      };

      const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          for (const node of Array.from(mutation.addedNodes)) {
            if (!(node instanceof Element)) continue;
            const directHit = checkSuspiciousElement(node);
            if (directHit) {
              triggerTeacherLeakRef.current(directHit);
              return;
            }
            if (!node.closest('#root')) {
              const nestedIframe = node.querySelector('iframe');
              if (nestedIframe) {
                const nestedHit = checkSuspiciousElement(nestedIframe);
                if (nestedHit) {
                  triggerTeacherLeakRef.current(nestedHit);
                  return;
                }
              }
            }
          }
        }
      });

      observer.observe(document.documentElement, { childList: true, subtree: true });
      cleanups.push(() => observer.disconnect());
    }

    if (teacherFocusGuard) {
      let lastViewport = { w: window.innerWidth, h: window.innerHeight };
      let lastExternalBlurAt = 0;

      const handleBlur = () => {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'IFRAME') return;
        lastExternalBlurAt = Date.now();
      };

      const handleResize = () => {
        const now = Date.now();
        const nextW = window.innerWidth;
        const nextH = window.innerHeight;
        const widthDrop = lastViewport.w > 0 ? (lastViewport.w - nextW) / lastViewport.w : 0;
        const heightDrop = lastViewport.h > 0 ? (lastViewport.h - nextH) / lastViewport.h : 0;
        lastViewport = { w: nextW, h: nextH };

        if (
          !document.hasFocus() &&
          now - lastExternalBlurAt <= 950 &&
          !document.fullscreenElement &&
          (widthDrop >= 0.18 || heightDrop >= 0.18)
        ) {
          triggerTeacherLeakRef.current('Sudden screen takeover / split-lock detected');
        }
      };

      window.addEventListener('blur', handleBlur);
      window.addEventListener('resize', handleResize);
      cleanups.push(() => {
        window.removeEventListener('blur', handleBlur);
        window.removeEventListener('resize', handleResize);
      });
    }

    if (teacherCameraGuard && navigator.mediaDevices?.getUserMedia) {
      let cancelled = false;
      let streamRef: MediaStream | null = null;
      let intervalId: ReturnType<typeof setInterval> | null = null;
      let prevFrame: Uint8ClampedArray | null = null;
      let frameIndex = 0;

      const startCameraWatch = async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: 160, height: 120 },
            audio: false,
          });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          setTeacherCameraError(null);
          streamRef = stream;

          const video = document.createElement('video');
          video.muted = true;
          video.playsInline = true;
          video.srcObject = stream;
          await video.play().catch(() => {});

          const canvas = document.createElement('canvas');
          canvas.width = 48;
          canvas.height = 36;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;

          intervalId = setInterval(() => {
            if (cancelled || video.readyState < 2) return;
            ctx.drawImage(video, 0, 0, 48, 36);
            const data = ctx.getImageData(0, 0, 48, 36).data;
            frameIndex += 1;

            if (prevFrame && frameIndex > 7) {
              let changedPixels = 0;
              const totalPixels = 48 * 36;
              for (let i = 0; i < data.length; i += 4) {
                const lumaA = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
                const lumaB = prevFrame[i] * 0.299 + prevFrame[i + 1] * 0.587 + prevFrame[i + 2] * 0.114;
                if (Math.abs(lumaA - lumaB) > 32) {
                  changedPixels += 1;
                }
              }
              if (changedPixels / totalPixels >= 0.28) {
                triggerTeacherLeakRef.current('Camera motion approach detected');
                return;
              }
            }
            prevFrame = new Uint8ClampedArray(data);
          }, 420);
        } catch {
          if (!cancelled) {
            setTeacherCameraError('Camera permission denied or unavailable.');
            setTeacherCameraGuard(false);
            try {
              localStorage.setItem('ct_teacher_camera_guard', 'false');
            } catch {}
          }
        }
      };

      void startCameraWatch();
      cleanups.push(() => {
        cancelled = true;
        if (intervalId) clearInterval(intervalId);
        if (streamRef) {
          streamRef.getTracks().forEach((t) => t.stop());
        }
      });
    }

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [
    teacherDetectorEnabled,
    teacherExtensionGuard,
    teacherFocusGuard,
    teacherCameraGuard,
    showWindows11Screen,
    isStoryModeFullscreen,
    showSiteShutdown,
    panicMode,
    teacherLeakPhase,
    isIntro,
  ]);

  // Mobile Device Shake Shield (shaking the device only)
  useEffect(() => {
    const active =
      shakeShieldEnabled &&
      shakePermissionStatus !== 'denied' &&
      !showWindows11Screen &&
      !isStoryModeFullscreen &&
      !showSiteShutdown &&
      !panicMode &&
      teacherLeakPhase === 'idle' &&
      !isIntro;

    if (!active || typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return;

    let lastSample: { x: number; y: number; z: number } | null = null;
    let lastSpikeAt = 0;
    const spikeTimestamps: number[] = [];

    const handleDeviceMotion = (e: DeviceMotionEvent) => {
      const linear = e.acceleration;
      const withGravity = e.accelerationIncludingGravity;
      const now = Date.now();

      let isStrongImpulse = false;

      if (linear && (linear.x !== null || linear.y !== null || linear.z !== null)) {
        const mag = Math.hypot(linear.x || 0, linear.y || 0, linear.z || 0);
        if (mag >= 17.5) {
          isStrongImpulse = true;
        }
      } else if (withGravity) {
        const x = withGravity.x || 0;
        const y = withGravity.y || 0;
        const z = withGravity.z || 0;
        if (lastSample) {
          const delta = Math.abs(x - lastSample.x) + Math.abs(y - lastSample.y) + Math.abs(z - lastSample.z);
          if (delta >= 25) {
            isStrongImpulse = true;
          }
        }
        lastSample = { x, y, z };
      }

      if (!isStrongImpulse) return;
      if (now - lastSpikeAt < 90) return;
      lastSpikeAt = now;

      spikeTimestamps.push(now);
      while (spikeTimestamps.length > 0 && now - spikeTimestamps[0] > 750) {
        spikeTimestamps.shift();
      }
      if (spikeTimestamps.length >= 3) {
        spikeTimestamps.length = 0;
        triggerTeacherLeakRef.current('Device shake shield triggered');
      }
    };

    window.addEventListener('devicemotion', handleDeviceMotion);
    return () => {
      window.removeEventListener('devicemotion', handleDeviceMotion);
    };
  }, [
    shakeShieldEnabled,
    shakePermissionStatus,
    showWindows11Screen,
    isStoryModeFullscreen,
    showSiteShutdown,
    panicMode,
    teacherLeakPhase,
    isIntro,
  ]);

  // Tab Title & Icon Stealth Cloaker (preset or auto-cloak when switching away to another tab)
  useEffect(() => {
    const updateAwayState = () => {
      setIsTabHiddenOrBlurred(document.visibilityState === 'hidden' || !document.hasFocus());
    };
    const handleFocus = () => {
      setIsTabHiddenOrBlurred(document.visibilityState === 'hidden');
    };
    const handleBlur = () => {
      if (document.activeElement?.tagName === 'IFRAME') return;
      setIsTabHiddenOrBlurred(true);
    };

    document.addEventListener('visibilitychange', updateAwayState);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', updateAwayState);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  useEffect(() => {
    const effectivePreset: 'default' | 'classroom' | 'docs' | 'drive' | 'canvas' | 'khan' =
      panicMode
        ? 'classroom'
        : tabCloakPreset !== 'default'
          ? tabCloakPreset
          : tabAutoCloakOnLeave && isTabHiddenOrBlurred
            ? 'docs'
            : 'default';

    const preset = TAB_CLOAK_PRESETS[effectivePreset];
    document.title = preset.title;

    let iconEl = document.querySelector<HTMLLinkElement>('link[rel*="icon"]');
    if (!iconEl) {
      iconEl = document.createElement('link');
      iconEl.rel = 'icon';
      document.head.appendChild(iconEl);
    }
    iconEl.href = preset.icon;
  }, [panicMode, tabCloakPreset, tabAutoCloakOnLeave, isTabHiddenOrBlurred]);

  // Mute media elements and pause Galaxy Music while Teacher Leak / Boss Key cover is active, restoring cleanly on exit
  const panicMutedNodesRef = useRef<HTMLMediaElement[]>([]);
  useEffect(() => {
    if (panicMode) {
      const mutedSet = new Set<HTMLMediaElement>(panicMutedNodesRef.current);
      const muteMediaInDoc = (doc: Document | null | undefined) => {
        if (!doc) return;
        doc.querySelectorAll('audio, video').forEach((node) => {
          const media = node as HTMLMediaElement;
          if (!media.muted) {
            media.muted = true;
            mutedSet.add(media);
          }
        });
      };

      const applyPanicMute = () => {
        muteMediaInDoc(document);
        document.querySelectorAll('iframe').forEach((frame) => {
          try {
            frame.contentWindow?.postMessage({ type: 'CENTRALTOK_VOLUME', volume: 0, muted: true }, '*');
            muteMediaInDoc(frame.contentDocument);
          } catch {}
        });
        panicMutedNodesRef.current = Array.from(mutedSet);
      };

      try {
        const rawTrack = localStorage.getItem('aura_current_track');
        if (rawTrack) {
          const parsed = JSON.parse(rawTrack);
          if (parsed?.isPlaying) {
            wasAuraPlayingBeforePanicRef.current = true;
          }
        }
      } catch {}

      applyPanicMute();
      try {
        localStorage.setItem('aura_player_command', JSON.stringify({ action: 'pause', timestamp: Date.now() }));
      } catch {}

      const guardInterval = setInterval(applyPanicMute, 600);
      return () => clearInterval(guardInterval);
    }

    if (panicMutedNodesRef.current.length > 0) {
      panicMutedNodesRef.current.forEach((media) => {
        try {
          media.muted = false;
        } catch {}
      });
      panicMutedNodesRef.current = [];
    }
    document.querySelectorAll('iframe').forEach((frame) => {
      try {
        frame.contentWindow?.postMessage({ type: 'CENTRALTOK_VOLUME', volume: 0.85, muted: false }, '*');
        frame.contentDocument?.querySelectorAll('audio, video').forEach((node) => {
          (node as HTMLMediaElement).muted = false;
        });
      } catch {}
    });
    if (wasAuraPlayingBeforePanicRef.current) {
      wasAuraPlayingBeforePanicRef.current = false;
      try {
        localStorage.setItem('aura_player_command', JSON.stringify({ action: 'play', timestamp: Date.now() }));
      } catch {}
    }
  }, [panicMode]);

  if (showWindows11Screen) {
    return (
      <div className="fixed inset-0 z-[3500] bg-black overflow-hidden">
        <GitHubUpdateBanner />
        <iframe
          src="https://zevrobloxdoors2.github.io/Windows11-Unblocked/"
          className="w-full h-full border-none block"
          allow="fullscreen; autoplay; clipboard-write; encrypted-media; gamepad"
          allowFullScreen
          title="Windows 11"
        />
        {isStaffOrOwner && (
          <div ref={win11MenuRef} className="fixed top-3 left-3 z-[3600] select-none">
            <button
              type="button"
              onClick={() => setWin11MenuOpen((prev) => !prev)}
              aria-label="Staff switch menu"
              aria-expanded={win11MenuOpen}
              className="w-9 h-9 rounded-lg bg-zinc-950/80 hover:bg-zinc-900 backdrop-blur-md border border-white/20 shadow-lg flex flex-col items-center justify-center gap-[4px] transition-all cursor-pointer"
              title="Staff Menu"
            >
              <span className="w-4 h-[2px] rounded-full bg-white block" />
              <span className="w-4 h-[2px] rounded-full bg-white block" />
              <span className="w-4 h-[2px] rounded-full bg-white block" />
            </button>
            {win11MenuOpen && (
              <div className="mt-2 w-56 rounded-xl bg-zinc-950/95 backdrop-blur-xl border border-white/15 shadow-2xl p-1.5 text-white">
                <button
                  type="button"
                  onClick={() => {
                    setWin11MenuOpen(false);
                    setWin11StaffBypass(true);
                  }}
                  className="w-full px-3 py-2.5 rounded-lg text-left text-xs font-bold bg-gradient-to-r from-purple-600/85 to-pink-600/85 hover:from-purple-500 hover:to-pink-500 text-white transition-all flex items-center justify-between cursor-pointer"
                >
                  <span>Switch back to GalaxyTok</span>
                  <CornerDownLeft size={14} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (showSiteShutdown) {
    return (
      <div className="fixed inset-0 z-[3400] flex flex-col bg-black text-white overflow-hidden select-none">
        <GitHubUpdateBanner />
        <BookmarkBanner forceVisible />
        <SiteShutdownOverlay
          mode={shutdownMode as 'invited' | 'full'}
          expectedPin={shutdownPin}
          onUnlock={() => {
            setShutdownUnlockKey(expectedUnlockToken);
            try {
              sessionStorage.setItem('ct_shutdown_unlock_key', expectedUnlockToken);
            } catch {}
          }}
        />
      </div>
    );
  }

  return (
    <div className={isStoryModeFullscreen ? 'flex flex-col h-screen bg-black text-zinc-50 overflow-hidden' : 'flex flex-col h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50 overflow-hidden transition-colors'}>
      {!isStoryModeFullscreen && <GitHubUpdateBanner />}
      {!isStoryModeFullscreen && <BookmarkBanner />}
      {!isStoryModeFullscreen && <AnnouncementBanner />}

      {/* GalaxyTok V3 Desktop Top Navigation Header */}
      {!isIntro && !isStoryModeFullscreen && (
        <header className="hidden md:flex items-center justify-between px-6 py-2.5 border-b border-zinc-200/80 dark:border-purple-500/20 bg-white/95 dark:bg-[#090714]/90 backdrop-blur-xl shrink-0 z-40">
          {/* GalaxyTok V3 Cosmic Infinity Logo */}
          <Link to="/" className="flex items-center gap-2.5 group select-none">
            <div className="relative w-9 h-9 flex items-center justify-center">
              <svg viewBox="0 0 64 36" className="w-9 h-6 drop-shadow-[0_0_10px_rgba(168,85,247,0.55)] transition-transform duration-300 group-hover:scale-105" fill="none">
                <defs>
                  <linearGradient id="gtNavInfinity" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#9333ea" />
                    <stop offset="50%" stopColor="#e879f9" />
                    <stop offset="100%" stopColor="#22d3ee" />
                  </linearGradient>
                </defs>
                <path
                  d="M 32 18 C 38 6, 56 6, 56 18 C 56 30, 38 30, 32 18 C 26 6, 8 6, 8 18 C 8 30, 26 30, 32 18 Z"
                  stroke="url(#gtNavInfinity)"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <span className="font-display text-2xl font-black tracking-tight text-zinc-900 dark:text-white inline-flex items-baseline gap-1">
              <span>
                <span className="galaxy-text-sky">Galaxy</span>
                <span>Tok</span>
              </span>
              <span className="text-[10px] font-black uppercase tracking-widest bg-gradient-to-r from-purple-500 to-cyan-400 bg-clip-text text-transparent">
                V3
              </span>
            </span>
          </Link>

          {/* Cosmic Search Bar */}
          <div className="flex-1 max-w-md mx-8 select-text">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center bg-zinc-100 dark:bg-zinc-900/90 hover:bg-zinc-200/70 dark:hover:bg-zinc-800/90 rounded-full px-4 py-2 border border-transparent focus-within:border-purple-500/60 dark:focus-within:border-purple-400/60 focus-within:shadow-[0_0_18px_rgba(168,85,247,0.18)] transition-all select-text">
              <input 
                type="text" 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search creators, schools, and videos" 
                className="w-full bg-transparent text-sm outline-none text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 pr-2 select-text cursor-text pointer-events-auto"
              />
              {searchQuery && (
                <button 
                  type="button" 
                  onClick={() => setSearchQuery('')}
                  className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-1 mr-1"
                >
                  <X size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowCommandSearch(true)}
                className="hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-200/80 dark:bg-zinc-800 text-[10px] font-mono font-bold text-zinc-500 dark:text-zinc-400 hover:text-purple-500 dark:hover:text-purple-300 border border-zinc-300/60 dark:border-zinc-700/70 shrink-0 cursor-pointer transition-colors"
                title="Quick Command Search (Press / or Ctrl+K)"
              >
                <Command size={10} />
                <span>/</span>
              </button>
              <div className="w-px h-4 bg-zinc-300 dark:bg-zinc-700 mx-2" />
              <button type="submit" className="text-zinc-400 hover:text-purple-500 dark:hover:text-purple-300 p-1 transition-colors">
                <Search size={17} />
              </button>
            </form>
          </div>

          {/* Right Header Navigation */}
          <div className="flex items-center gap-3">
            <Link 
              to="/upload"
              onClick={(e) => handleNavClick(e, '/upload')}
              className="flex items-center gap-2 px-4 py-1.5 rounded-lg font-bold text-xs uppercase tracking-wider border border-purple-500/30 dark:border-purple-400/30 hover:bg-purple-500/10 transition-all text-zinc-800 dark:text-zinc-100 shadow-sm"
            >
              <PlusSquare size={16} className="text-purple-500 dark:text-purple-400" />
              <span>Upload</span>
            </Link>

            <button
              onClick={() => {
                if (!currentUser) setShowAuthModal(true);
                else navigate('/messages');
              }}
              className="relative p-2 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-full transition-colors"
              title="Messages"
            >
              <MessageSquare size={20} />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 bg-[#FE2C55] text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center animate-pulse">
                  {unreadCount}
                </span>
              )}
            </button>

            <button 
              onClick={handleToggleDnd}
              className={`relative p-2 rounded-full transition-colors ${
                dndEnabled
                  ? 'bg-amber-500/15 text-amber-500 hover:bg-amber-500/25'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
              title={dndEnabled ? 'Do Not Disturb: ON (click to disable)' : 'Do Not Disturb: OFF (click to silence notifications)'}
            >
              {dndEnabled ? <BellOff size={20} /> : <Bell size={20} />}
              {dndEnabled && (
                <span className="absolute -bottom-0.5 right-0.5 text-[8px] font-black uppercase bg-amber-500 text-black px-1 rounded-full leading-tight">
                  DND
                </span>
              )}
            </button>

            <button
              onClick={() => setShowQualityModal(true)}
              className={`wiggy-btn flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                qualityMode === 'low'
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                  : 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/30 hover:bg-pink-500/20'
              }`}
              title="Compare & switch Low Quality vs High Quality (Wiggy Physics)"
            >
              {qualityMode === 'low' ? <Zap size={14} /> : <Sparkles size={14} />}
              <span>{qualityMode === 'low' ? 'Low Quality' : 'High Quality'}</span>
            </button>

            <button 
              onClick={toggleTheme}
              className="wiggy-btn p-2 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-full transition-colors"
              title="Appearance"
            >
              {theme === 'dark' ? <Sun size={20} className="text-amber-400" /> : <Moon size={20} className="text-indigo-600" />}
            </button>

            {!currentUser ? (
              <button 
                onClick={() => setShowAuthModal(true)}
                className="px-6 py-2 rounded-lg bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-600 hover:opacity-95 text-white font-bold text-sm shadow-md shadow-purple-500/25 transition-all active:scale-95"
              >
                Log in
              </button>
            ) : (
              <div 
                onClick={() => navigate(`/profile/${currentUser.handle}`)}
                className="flex items-center gap-2 cursor-pointer p-1 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
              >
                <img 
                  src={currentUser.avatarUrl || undefined} 
                  alt={currentUser.username} 
                  className="w-8 h-8 rounded-full bg-zinc-200 dark:bg-zinc-800 object-cover border border-zinc-300 dark:border-zinc-700" 
                />
                {currentUser.isCentralPro && <CentralProBadge />}
              </div>
            )}
          </div>
        </header>
      )}

      {/* Main Body: Desktop Sidebar + Content */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Sidebar - Desktop */}
        {!isIntro && !isStoryModeFullscreen && (
          <motion.div 
            id="desktop-sidebar"
            aria-hidden={isGameActive}
            {...(isGameActive ? ({ inert: '' } as any) : {})}
            animate={{ 
              x: isGameActive ? -256 : 0,
              width: isGameActive ? 0 : 256,
              opacity: isGameActive ? 0 : 1
            }}
            transition={{ duration: 0.5, ease: "easeInOut" }}
            className={`hidden md:flex flex-col shrink-0 h-full bg-white dark:bg-zinc-950 z-30 hide-scrollbar select-none ${
              isGameActive
                ? 'pointer-events-none overflow-hidden p-0 border-r-0'
                : 'border-r border-zinc-200/80 dark:border-zinc-800/80 p-3 overflow-y-auto'
            }`}
          >
            {/* Primary Navigation (TikTok Style) */}
            <nav className="space-y-1 pb-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
              {navItems.map((item) => {
                const isActive = isSidebarItemActive(item.path);
                const isMessages = item.label === 'Messages';
                return (
                  <Link 
                    key={item.label} 
                    to={item.path}
                    onClick={(e) => handleNavClick(e, item.path)}
                    className={`wiggy-btn flex items-center gap-3.5 px-3 py-2.5 rounded-xl transition-all relative group ${
                      isActive 
                        ? 'text-purple-600 dark:text-purple-300 font-black bg-gradient-to-r from-purple-500/15 via-fuchsia-500/10 to-transparent' 
                        : 'hover:bg-zinc-100 dark:hover:bg-zinc-900/80 font-bold text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <item.icon className={`transition-all ${isActive ? 'fill-current scale-105 text-purple-600 dark:text-purple-400' : 'group-hover:scale-105'}`} size={22} strokeWidth={isActive ? 2.5 : 2} />
                    <span className="text-base tracking-tight">{item.label}</span>
                    {isMessages && unreadCount > 0 && (
                      <span className="ml-auto bg-gradient-to-r from-purple-600 to-pink-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full animate-bounce">
                        {unreadCount}
                      </span>
                    )}
                    {isActive && (
                      <motion.div layoutId="nav-active" className="absolute left-0 w-1.5 h-6 bg-gradient-to-b from-purple-500 via-fuchsia-500 to-cyan-400 rounded-r-full" />
                    )}
                  </Link>
                );
              })}
            </nav>

            {/* Apps Category */}
            <div className="py-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
              <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider px-3 mb-1.5">
                Apps
              </p>
              <Link
                to="/apps"
                onClick={(e) => handleNavClick(e, '/apps')}
                className={`wiggy-btn flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all relative group ${
                  location.pathname === '/apps'
                    ? 'text-purple-600 dark:text-purple-300 font-black bg-gradient-to-r from-purple-500/15 via-fuchsia-500/10 to-transparent'
                    : 'hover:bg-zinc-100 dark:hover:bg-zinc-900/80 font-bold text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <LayoutGrid
                  className={`transition-all shrink-0 ${
                    location.pathname === '/apps'
                      ? 'text-purple-600 dark:text-purple-400 scale-105'
                      : 'text-cyan-500 group-hover:scale-105'
                  }`}
                  size={20}
                  strokeWidth={location.pathname === '/apps' ? 2.5 : 2}
                />
                <span className="text-sm tracking-tight truncate">Apps</span>
                <span className="ml-auto shrink-0 px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-500/25 text-[10px] font-black">
                  {APPS.length}
                </span>
                {location.pathname === '/apps' && (
                  <motion.div layoutId="nav-active" className="absolute left-0 w-1.5 h-6 bg-gradient-to-b from-purple-500 via-fuchsia-500 to-cyan-400 rounded-r-full" />
                )}
              </Link>
            </div>

            {/* Teacher Bypass/Tools Category */}
            <div className="py-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
              <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider px-3 mb-1.5">
                Teacher Bypass/Tools
              </p>
              <Link
                to="/teacher-tools"
                className={`wiggy-btn flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all relative group ${
                  location.pathname === '/teacher-tools'
                    ? 'text-purple-600 dark:text-purple-300 font-black bg-gradient-to-r from-purple-500/15 via-fuchsia-500/10 to-transparent'
                    : 'hover:bg-zinc-100 dark:hover:bg-zinc-900/80 font-bold text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <ShieldCheck
                  className={`transition-all shrink-0 ${
                    location.pathname === '/teacher-tools'
                      ? 'text-purple-600 dark:text-purple-400 scale-105'
                      : 'text-red-500 group-hover:scale-105'
                  }`}
                  size={20}
                  strokeWidth={location.pathname === '/teacher-tools' ? 2.5 : 2}
                />
                <span className="text-sm tracking-tight truncate">Teacher Bypass/Tools</span>
                <span className="ml-auto shrink-0 px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-black uppercase tracking-wider">
                  BETA
                </span>
                {location.pathname === '/teacher-tools' && (
                  <motion.div layoutId="nav-active" className="absolute left-0 w-1.5 h-6 bg-gradient-to-b from-purple-500 via-fuchsia-500 to-cyan-400 rounded-r-full" />
                )}
              </Link>
            </div>

            {/* Suggested Creators Section (Classic TikTok Sidebar) */}
            {suggestedUsers.length > 0 && (
              <div className="py-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
                <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider px-3 mb-2">
                  SUGGESTED ACCOUNTS
                </p>
                <div className="space-y-1">
                  {suggestedUsers.map(u => (
                    <Link
                      key={u.id}
                      to={`/profile/${u.handle}`}
                      className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors group"
                    >
                      <div className="relative shrink-0">
                        <img src={u.avatarUrl || undefined} alt="" className="w-7 h-7 rounded-full bg-zinc-200 dark:bg-zinc-800 object-cover" />
                        {isUserOnline(u) && u.showActivityStatus !== false && !u.isGhostMode && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-950" title="Online now" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate text-zinc-800 dark:text-zinc-200 group-hover:text-[#FE2C55] flex items-center gap-1">
                          <span>{u.username}</span>
                          {u.isVerified && <HolographicBadge />}
                        </p>
                        <p className="text-[10px] text-zinc-400 truncate">@{u.handle}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Profile Frame & GalaxyPro Section */}
            <div className="py-3 space-y-3">
              {!currentUser ? (
                <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-purple-500/20 text-center space-y-2">
                  <p className="text-xs text-zinc-500">Log in to like videos, comment, and follow creators across GalaxyTok.</p>
                  <button 
                    onClick={() => setShowAuthModal(true)}
                    className="w-full py-2 bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-600 hover:opacity-95 text-white font-bold text-xs rounded-xl shadow-md transition-all active:scale-95"
                  >
                    Log in
                  </button>
                </div>
              ) : (
                <div 
                  onClick={() => navigate(`/profile/${currentUser.handle}`)}
                  className="flex items-center gap-3 p-2 rounded-2xl hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer border border-zinc-200/60 dark:border-zinc-800/60 bg-zinc-50/50 dark:bg-zinc-900/50"
                >
                  <img src={currentUser.avatarUrl || undefined} alt={currentUser.username} className="w-10 h-10 rounded-xl bg-zinc-200 dark:bg-zinc-800 object-cover border border-zinc-200 dark:border-zinc-800 shadow-sm" />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm truncate flex items-center gap-1">
                      <span className={currentUser.displayNameFont || ''}>{currentUser.username}</span>
                      {currentUser.isVerified && <HolographicBadge />}
                      {currentUser.isCentralPro && <CentralProBadge />}
                    </p>
                    <p className="text-xs text-zinc-500 truncate">@{currentUser.handle}</p>
                  </div>
                </div>
              )}

              {/* GalaxyPro Section below person profile frame */}
              <div 
                onClick={() => setShowCentralProModal(true)}
                className="group relative cursor-pointer overflow-hidden rounded-2xl p-2.5 bg-gradient-to-r from-purple-950/90 via-indigo-950/90 to-slate-900/90 border border-purple-400/40 hover:border-purple-300 hover:shadow-[0_0_22px_rgba(168,85,247,0.38)] transition-all duration-300"
              >
                <div className="absolute inset-0 bg-gradient-to-r from-purple-500/15 via-fuchsia-500/10 to-cyan-500/15 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                <div className="relative flex items-center justify-between">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-500 via-fuchsia-500 to-cyan-400 flex items-center justify-center text-white shadow-md shadow-purple-500/30 group-hover:scale-110 group-hover:rotate-6 transition-transform shrink-0">
                      <Rocket size={16} className="animate-pulse" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-purple-200 via-fuchsia-200 to-cyan-200">
                          GALAXYPRO
                        </span>
                        {currentUser?.isCentralPro ? (
                          <span className="text-[9px] px-1.5 py-0.2 bg-emerald-500/20 text-emerald-300 font-extrabold rounded-full border border-emerald-400/30">
                            PRO
                          </span>
                        ) : (
                          <span className="text-[9px] px-1.5 py-0.2 bg-purple-500/20 text-purple-200 font-extrabold rounded-full border border-purple-400/30">
                            $0.50
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-zinc-400 truncate group-hover:text-purple-200 transition-colors">
                        {currentUser?.isCentralPro ? 'Cosmic Perks Active' : 'Banners, Fonts & Perks'}
                      </p>
                    </div>
                  </div>
                  <Sparkles size={14} className="text-purple-300 shrink-0 animate-spin" style={{ animationDuration: '6s' }} />
                </div>
              </div>
            </div>

            {/* TikTok Desktop Footer Links */}
            <div className="mt-auto pt-4 text-[11px] text-zinc-400 leading-relaxed border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-2.5">
              <button
                type="button"
                onClick={() => setShowQualityModal(true)}
                className="wiggy-btn w-full flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold text-xs transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Sliders size={14} className={qualityMode === 'low' ? 'text-emerald-500' : 'text-pink-500'} />
                  <span>Quality Mode</span>
                </span>
                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                  qualityMode === 'low'
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : 'bg-pink-500/15 text-pink-500'
                }`}>
                  {qualityMode === 'low' ? 'Low' : 'High'}
                </span>
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => togglePanicMode()}
                  className="flex-1 flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold text-xs transition-colors cursor-pointer"
                  title="Instant Classroom cover + mute (Press ` or Tab)"
                >
                  <span className="flex items-center gap-2">
                    <BookOpen size={14} className="text-emerald-500" />
                    <span>Boss Key</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold text-zinc-500 dark:text-zinc-400">
                    {panicKeyMode === 'both' ? '` / Tab' : panicKeyMode === 'backquote' ? '`' : 'Tab'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const order: ('both' | 'backquote' | 'tab')[] = ['both', 'backquote', 'tab'];
                    const next = order[(order.indexOf(panicKeyMode) + 1) % order.length];
                    setPanicKeyMode(next);
                  }}
                  className="px-2.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-[10px] font-bold text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                  title="Cycle Boss Key shortcut (` / Tab)"
                >
                  Key
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowSecurityShieldModal(true)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold text-xs transition-colors cursor-pointer"
                title="Configure Auto Teacher Leak Detector & Screen Shield (Shift + ~)"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck size={14} className={teacherDetectorEnabled ? 'text-emerald-500' : 'text-zinc-400'} />
                  <span>Teacher Shield</span>
                </span>
                <span className={`flex items-center gap-1.5 text-[10px] font-black uppercase ${teacherDetectorEnabled ? 'text-emerald-500' : 'text-zinc-400'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${teacherDetectorEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-zinc-500'}`} />
                  {teacherDetectorEnabled ? 'Auto' : 'Off'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPrivacyBlurAutoOnLeave(!privacyBlurAutoOnLeave)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold text-xs transition-colors cursor-pointer"
                title="Cursor-Off Blur: blurs the page whenever your cursor leaves the site. Turning it off keeps DM Blur ON for screenshot safety."
              >
                <span className="flex items-center gap-2">
                  <EyeOff size={14} className={privacyBlurAutoOnLeave ? 'text-purple-500' : 'text-zinc-400'} />
                  <span>Privacy Blur</span>
                </span>
                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                  privacyBlurAutoOnLeave
                    ? 'bg-purple-500/15 text-purple-500'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                }`}>
                  {privacyBlurAutoOnLeave ? 'On' : 'DM Safe'}
                </span>
              </button>
              <div className="flex flex-wrap gap-x-2 gap-y-1">
                <span className="hover:underline cursor-pointer">About</span>
                <span className="hover:underline cursor-pointer">Newsroom</span>
                <span className="hover:underline cursor-pointer">Contact</span>
                <span className="hover:underline cursor-pointer">Careers</span>
                <span className="hover:underline cursor-pointer">Community</span>
                <span className="hover:underline cursor-pointer">Guidelines</span>
                <span className="hover:underline cursor-pointer">Terms</span>
                <span className="hover:underline cursor-pointer">Privacy</span>
                <Link to="/dmca" className="text-pink-500 font-bold hover:underline cursor-pointer">DMCA</Link>
              </div>
              <p className="text-[10px] text-zinc-500">© 2026 GalaxyTok V3</p>
            </div>
          </motion.div>
        )}

        {/* Main Content */}
        <main id="main-content" className={`flex-1 min-h-0 relative h-full max-h-full overflow-hidden flex justify-center ${isStoryModeFullscreen ? '' : 'transition-all duration-500'} ${isGameActive ? 'pl-0' : ''}`}>
          {children}
        </main>
      </div>

      {!isStoryModeFullscreen && <MiniPlayer />}

      {messageToast && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            if (document.fullscreenElement) {
              void document.exitFullscreen().catch(() => {});
            }
            setIsStoryModeFullscreen(false);
            if (isGameActive) {
              setIsGameActive(false);
              setActiveGameUrl('');
              setActiveGameTitle(null);
              if (currentUser) {
                void updateUserGame(currentUser.id, null).catch(() => {});
              }
            }
            navigate(`/messages/${messageToast.handle}`);
            setMessageToast(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              (e.currentTarget as HTMLDivElement).click();
            }
          }}
          className="fixed top-6 left-1/2 -translate-x-1/2 z-[2500] flex items-center gap-4 rounded-2xl bg-white dark:bg-zinc-900 border border-pink-200 dark:border-pink-800 pl-5 pr-3 py-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.45)] cursor-pointer transition-transform hover:scale-[1.03] active:scale-95"
        >
          <div className="relative shrink-0">
            <img src={messageToast.avatarUrl || undefined} alt="" className="w-11 h-11 rounded-full bg-zinc-200 dark:bg-zinc-800 border-2 border-pink-500 object-cover" />
            <div className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-pink-600 rounded-full border-2 border-white dark:border-zinc-900" />
          </div>
          <div className="text-left pr-2">
            <strong className="block text-sm text-zinc-900 dark:text-white font-black tracking-tight">{messageToast.username}</strong>
            <span className="text-xs font-bold text-zinc-500 flex items-center gap-1">
              <MessageSquare size={10} className="text-pink-600" /> New message received · Click to open
            </span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMessageToast(null);
            }}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
            aria-label="Dismiss message notification"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {!isStoryModeFullscreen && rewardToast && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-[1000] w-[94%] max-w-sm flex flex-col gap-3 rounded-2xl ${rewardToast.isImportant ? 'bg-indigo-700' : 'bg-indigo-600'} text-white p-4 shadow-[0_20px_50px_rgba(79,70,229,0.3)] animate-in slide-in-from-top-10 duration-500 border border-white/20`}>
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
               <img src={rewardToast.fromUserAvatar || 'https://api.dicebear.com/7.x/bottts/svg?seed=owner'} alt="" className="w-12 h-12 rounded-full border-2 border-white/30" />
               <div className="absolute -bottom-1 -right-1 bg-white text-indigo-600 rounded-full p-1 shadow-lg">
                  <ShieldCheck size={14} />
               </div>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <h4 className="font-bold text-sm truncate">Message from @{rewardToast.fromUserHandle}</h4>
                {rewardToast.isImportant && (
                  <span className="bg-red-500 text-white text-[8px] font-black uppercase px-1.5 py-0.5 rounded tracking-widest animate-pulse">Important</span>
                )}
              </div>
              <p className="text-[11px] leading-tight opacity-90 line-clamp-2">{rewardToast.message}</p>
            </div>
            <button 
              onClick={async () => {
                if (currentUser) await markNotificationAsRead(rewardToast.id);
                setRewardToast(null);
              }}
              className="p-1.5 hover:bg-white/10 rounded-lg transition-colors shrink-0"
            >
              <X size={18} />
            </button>
          </div>

          {rewardToast.actionButton && (
            <button
              onClick={async () => {
                if (rewardToast.actionButton?.action === 'show_tradient_info') {
                  setShowTradientInfo(true);
                }
                if (currentUser) await markNotificationAsRead(rewardToast.id);
                setRewardToast(null);
              }}
              className="w-full py-2.5 bg-white text-indigo-600 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-zinc-100 transition-colors shadow-lg"
            >
              {rewardToast.actionButton.text}
            </button>
          )}
        </div>
      )}

      {!isStoryModeFullscreen && <TradientInfoModal isOpen={showTradientInfo} onClose={() => setShowTradientInfo(false)} />}

      {/* Staff Intercom DM Toast */}
      {!isStoryModeFullscreen && intercomToast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[1005] w-[94%] max-w-md bg-zinc-950 text-white border border-emerald-500 rounded-2xl p-4 shadow-[0_20px_50px_rgba(16,185,129,0.35)] animate-in slide-in-from-top-10 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-emerald-600 flex items-center justify-center shrink-0 text-white shadow-lg">
            <MessageCircle size={22} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
              Staff Intercom · {intercomToast.staffName}
            </p>
            <p className="text-xs font-semibold text-zinc-100 line-clamp-2 mt-0.5">{intercomToast.message}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={async () => {
                if (currentUser) await markNotificationAsRead(intercomToast.id);
                const rid = intercomToast.reportId;
                setIntercomToast(null);
                navigate(`/messages/intercom/${rid}`);
              }}
              className="px-3 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-[11px] font-black rounded-xl transition-all shadow-lg cursor-pointer"
            >
              Open
            </button>
            <button
              onClick={async () => {
                if (currentUser) await markNotificationAsRead(intercomToast.id);
                setIntercomToast(null);
              }}
              className="p-1.5 text-zinc-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}
      
      {/* Mobile Bottom Nav */}
      {!isIntro && !isStoryModeFullscreen && (
        <motion.div 
          id="mobile-bottom-nav"
          aria-hidden={isGameActive}
          {...(isGameActive ? ({ inert: '' } as any) : {})}
          animate={{ y: isGameActive ? 100 : 0 }}
          transition={{ duration: 0.5, ease: "easeInOut" }}
          className={`md:hidden fixed bottom-0 left-0 right-0 bg-white/85 dark:bg-[#090714]/85 backdrop-blur-2xl border-t border-zinc-200 dark:border-purple-500/20 flex items-center justify-around px-2 py-3 z-50 rounded-t-3xl shadow-[0_-10px_40px_rgba(0,0,0,0.2)] ${
            isGameActive ? 'pointer-events-none' : ''
          }`}
        >
          <Link to="/" onClick={(e) => handleNavClick(e, '/')} className="p-2.5 relative group">
            <Home size={26} className={location.pathname === '/' ? 'text-purple-500 fill-current drop-shadow-[0_0_8px_rgba(168,85,247,0.55)]' : 'text-zinc-500'} />
            {location.pathname === '/' && <motion.div layoutId="mob-nav" className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-purple-500 rounded-full" />}
          </Link>
          <Link to="/explore" onClick={(e) => handleNavClick(e, '/explore')} className="p-2.5 relative">
            <Compass size={26} className={location.pathname === '/explore' ? 'text-purple-500 fill-current drop-shadow-[0_0_8px_rgba(168,85,247,0.55)]' : 'text-zinc-500'} />
            {location.pathname === '/explore' && <motion.div layoutId="mob-nav" className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-purple-500 rounded-full" />}
          </Link>
          <Link to="/upload" onClick={(e) => handleNavClick(e, '/upload')} className="p-1 transform hover:scale-110 active:scale-95 transition-transform">
            <div className="w-12 h-8 rounded-xl bg-gradient-to-br from-cyan-400 via-purple-500 to-fuchsia-600 p-[2px] shadow-lg shadow-purple-500/25">
              <div className="w-full h-full bg-black dark:bg-zinc-900 rounded-[10px] flex items-center justify-center">
                <PlusSquare size={20} className="text-white" />
              </div>
            </div>
          </Link>
          <Link to="/messages" onClick={(e) => handleNavClick(e, '/messages')} className="p-2.5 relative">
            <MessageSquare size={26} className={location.pathname === '/messages' ? 'text-purple-500 fill-current drop-shadow-[0_0_8px_rgba(168,85,247,0.55)]' : 'text-zinc-500'} />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 bg-purple-600 text-white text-[8px] font-black w-4 h-4 rounded-full flex items-center justify-center border-2 border-white dark:border-zinc-950">
                {unreadCount}
              </span>
            )}
            {location.pathname === '/messages' && <motion.div layoutId="mob-nav" className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-purple-500 rounded-full" />}
          </Link>
          <Link to={currentUser ? `/profile/${currentUser.handle}` : '#'} onClick={(e) => handleNavClick(e, currentUser ? `/profile/${currentUser.handle}` : '#')} className="p-2.5 relative">
            {currentUser ? (
              <img src={currentUser.avatarUrl || undefined} className={`w-8 h-8 rounded-full bg-zinc-200 dark:bg-zinc-800 object-cover border-2 transition-all ${location.pathname.includes('/profile') ? 'border-purple-500 scale-110 shadow-[0_0_10px_rgba(168,85,247,0.45)]' : 'border-zinc-300 dark:border-zinc-700'}`} alt="" />
            ) : (
              <User size={26} className="text-zinc-500" />
            )}
            {location.pathname.includes('/profile') && <motion.div layoutId="mob-nav" className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-purple-500 rounded-full" />}
          </Link>
          <button
            type="button"
            onClick={() => setShowSecurityShieldModal(true)}
            className="p-2.5 relative cursor-pointer"
            aria-label="Teacher Shield & Security"
            title="Teacher Shield & Security"
          >
            <ShieldCheck size={24} className={teacherDetectorEnabled ? 'text-emerald-500' : 'text-zinc-500'} />
          </button>
        </motion.div>
      )}
      
      {!isStoryModeFullscreen && showAuthModal && <AuthModal onClose={() => setShowAuthModal(false)} />}
      
      {!isStoryModeFullscreen && showVerificationModal && currentUser && (
        <VerificationModal 
          user={currentUser} 
          onClose={() => setShowVerificationModal(false)} 
        />
      )}

      {!isStoryModeFullscreen && (
        <AnimatePresence>
          {activeIncomingCall && (
            <IncomingCallModal 
              call={activeIncomingCall} 
              onClose={() => setActiveIncomingCall(null)} 
            />
          )}
        </AnimatePresence>
      )}

      {/* Support Modal */}
      {!isStoryModeFullscreen && showSupportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl w-full max-w-md p-6 shadow-2xl border border-zinc-200 dark:border-zinc-800">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold flex items-center gap-2">
                <ShieldAlert size={24} className="text-pink-600" /> Support & Bug Report
              </h3>
              <button onClick={() => setShowSupportModal(false)} className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors">
                <X size={24} />
              </button>
            </div>
            
            {supportSent ? (
              <div className="bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 p-4 rounded-xl text-center font-medium">
                Your report has been sent to the staff. Thank you!
              </div>
            ) : !supportType ? (
              <div className="space-y-3">
                <p className="text-sm text-zinc-600 dark:text-zinc-400">Choose a request type.</p>
                <button onClick={() => setSupportType('support')} className="w-full bg-pink-600 hover:bg-pink-700 text-white font-bold py-3 rounded-xl">Support</button>
                <button onClick={() => setSupportType('bug')} className="w-full bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 font-bold py-3 rounded-xl">Bugs/Issues</button>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-zinc-600 dark:text-zinc-400">State your issue, and wait until a staff replies.</p>
                <textarea
                  value={supportMessage}
                  onChange={(e) => setSupportMessage(e.target.value)}
                  placeholder="What happened?"
                  className="w-full bg-zinc-100 dark:bg-zinc-800 border border-transparent rounded-xl p-4 min-h-[120px] focus:outline-none focus:border-pink-500 focus:bg-white dark:focus:bg-black transition-all resize-none"
                />
                <div>
                  <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-pink-500 cursor-pointer text-xs font-bold text-zinc-600 dark:text-zinc-300 transition-colors">
                    <Paperclip size={14} />
                    <span>{supportUploading ? 'Uploading attachment...' : supportMediaUrl ? 'Replace Image / Video' : 'Attach Image or Video of Issue (Optional)'}</span>
                    <input type="file" accept="image/*,video/*" onChange={handleSupportMediaUpload} className="hidden" disabled={supportUploading} />
                  </label>
                  {supportMediaError && <p className="text-xs text-red-500 mt-1">{supportMediaError}</p>}
                  {supportMediaUrl && (
                    <div className="mt-2 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-black">
                      {supportMediaType === 'video' ? (
                        <video src={supportMediaUrl} controls playsInline className="w-full max-h-40 object-contain" />
                      ) : (
                        <img src={supportMediaUrl} alt="Issue attachment" className="w-full max-h-40 object-contain" />
                      )}
                      <button
                        type="button"
                        onClick={() => { setSupportMediaUrl(''); setSupportMediaType(undefined); }}
                        className="w-full py-1 bg-red-600 text-white text-[10px] font-bold uppercase tracking-wider"
                      >
                        Remove Attachment
                      </button>
                    </div>
                  )}
                </div>
                <button
                  onClick={handleSupportSubmit}
                  disabled={!supportMessage.trim() || supportUploading}
                  className="w-full bg-pink-600 hover:bg-pink-700 text-white font-bold py-3 rounded-xl disabled:opacity-50 transition-colors"
                >
                  Send to Staff
                </button>
                <button onClick={() => setSupportType(null)} className="w-full text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-white">Back</button>
              </div>
            )}
          </div>
        </div>
      )}
      {!isStoryModeFullscreen && listenAlongHostId && listenAlongHost?.listeningState && (
        <div className="fixed bottom-20 md:bottom-4 left-4 z-[1600] flex items-center gap-3 bg-zinc-950/90 backdrop-blur-xl border border-cyan-500/40 text-white px-3.5 py-2.5 rounded-2xl shadow-2xl shadow-cyan-500/20 max-w-xs">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shrink-0 animate-spin-sideways">
            <Disc size={16} className="text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
              Listening with @{listenAlongHost.handle}
            </p>
            <p className="text-xs font-bold truncate">{listenAlongHost.listeningState.title}</p>
          </div>
          {(!isGameActive || !activeGameUrl.includes('CentralMusic.html')) && (
            <button
              onClick={() => {
                setActiveGameUrl('Apps/CentralMusic.html');
                setActiveGameTitle('Galaxy Music');
                setMiniPlayerTitle('Galaxy Music');
                setMiniPlayerActive(false);
                setIsGameActive(true);
                localStorage.setItem('aura_in_music_app', 'true');
                navigate('/apps?play=central-music');
              }}
              className="px-2.5 py-1 bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-black text-[10px] uppercase rounded-lg shrink-0"
            >
              Open
            </button>
          )}
          <button
            onClick={() => {
              setListenAlongHostId(null);
              localStorage.removeItem('aura_listen_along_target');
            }}
            className="p-1 text-zinc-400 hover:text-red-400 rounded-lg transition-colors"
            title="Stop Listening Along"
          >
            <X size={15} />
          </button>
        </div>
      )}
      {!isStoryModeFullscreen && <GlobalMusicBubble />}
      {!isStoryModeFullscreen && <IframeDomainNotice />}
      {!isStoryModeFullscreen && <CentralProModal isOpen={showCentralProModal} onClose={() => setShowCentralProModal(false)} />}
      {!isStoryModeFullscreen && (
        <SiteUpdateLogModal
          isOpen={showUpdateLogModal && !isIntro && !showSiteShutdown && !isGameActive}
          onContinue={(hideForToday) => {
            if (hideForToday) {
              try {
                localStorage.setItem(UPDATE_LOG_STORAGE_KEY, getLocalUpdateDayKey());
              } catch {}
            }
            setUpdateLogSessionDismissed(true);
            setShowUpdateLogModal(false);
          }}
        />
      )}
      {!isIntro && !isStoryModeFullscreen && showQualityModal && (
        <QualityComparisonModal
          currentMode={qualityMode}
          onSelect={(mode) => setQualityMode(mode)}
          onClose={() => setShowQualityModal(false)}
        />
      )}
      {!isStoryModeFullscreen && (
        <CommandSearchModal
          isOpen={showCommandSearch && !panicMode && !isIntro}
          onClose={() => setShowCommandSearch(false)}
          currentUserHandle={currentUser?.handle}
          theme={theme}
          qualityMode={qualityMode}
          onToggleTheme={toggleTheme}
          onOpenQualityModal={() => setShowQualityModal(true)}
          onTriggerBossKey={() => setPanicMode(true)}
          onTriggerTeacherLeak={() => triggerTeacherLeak('Manual Teacher Leak command')}
          onOpenSecurityShield={() => setShowSecurityShieldModal(true)}
        />
      )}
      <a
        ref={teacherRedirectLinkRef}
        href="https://classroom.google.com"
        target="_blank"
        rel="noopener noreferrer"
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      >
        Google Classroom
      </a>
      {!isStoryModeFullscreen && (
        <BossKeyClassroomCover
          isOpen={panicMode}
          panicKeyMode={panicKeyMode}
          teacherLeakReason={teacherLeakReason}
          onDismiss={handleReturnFromClassroom}
        />
      )}
      {!isStoryModeFullscreen && (
        <TeacherLeakOverlay isOpen={teacherLeakPhase === 'zooming'} />
      )}
      {!isStoryModeFullscreen && (
        <SecurityShieldModal
          isOpen={showSecurityShieldModal}
          onClose={() => setShowSecurityShieldModal(false)}
          detectorEnabled={teacherDetectorEnabled}
          onToggleDetector={(val) => {
            setTeacherDetectorEnabled(val);
            try {
              localStorage.setItem('ct_teacher_detector_enabled', String(val));
            } catch {}
          }}
          extensionGuard={teacherExtensionGuard}
          onToggleExtensionGuard={(val) => {
            setTeacherExtensionGuard(val);
            try {
              localStorage.setItem('ct_teacher_ext_guard', String(val));
            } catch {}
          }}
          focusGuard={teacherFocusGuard}
          onToggleFocusGuard={(val) => {
            setTeacherFocusGuard(val);
            try {
              localStorage.setItem('ct_teacher_focus_guard', String(val));
            } catch {}
          }}
          cameraGuard={teacherCameraGuard}
          onToggleCameraGuard={(val) => {
            setTeacherCameraError(null);
            setTeacherCameraGuard(val);
            try {
              localStorage.setItem('ct_teacher_camera_guard', String(val));
            } catch {}
          }}
          cameraError={teacherCameraError}
          onTestTeacherLeak={() => triggerTeacherLeak('Test Teacher Leak Shield')}
          shakeShieldEnabled={shakeShieldEnabled}
          onToggleShakeShield={async (val) => {
            if (val && typeof (window as any).DeviceMotionEvent?.requestPermission === 'function') {
              try {
                const res = await (window as any).DeviceMotionEvent.requestPermission();
                if (res !== 'granted') {
                  setShakePermissionStatus('denied');
                  setShakeShieldEnabled(false);
                  try {
                    localStorage.setItem('ct_shake_shield_enabled', 'false');
                  } catch {}
                  return;
                }
                setShakePermissionStatus('granted');
              } catch {
                setShakePermissionStatus('denied');
              }
            }
            setShakeShieldEnabled(val);
            try {
              localStorage.setItem('ct_shake_shield_enabled', String(val));
            } catch {}
          }}
          shakePermissionStatus={shakePermissionStatus}
          onRequestShakePermission={async () => {
            if (typeof (window as any).DeviceMotionEvent?.requestPermission === 'function') {
              try {
                const res = await (window as any).DeviceMotionEvent.requestPermission();
                if (res === 'granted') {
                  setShakePermissionStatus('granted');
                  setShakeShieldEnabled(true);
                  try {
                    localStorage.setItem('ct_shake_shield_enabled', 'true');
                  } catch {}
                } else {
                  setShakePermissionStatus('denied');
                }
              } catch {
                setShakePermissionStatus('denied');
              }
            } else {
              setShakePermissionStatus('ready');
            }
          }}
          privacyBlurAutoOnLeave={privacyBlurAutoOnLeave}
          onTogglePrivacyBlurAuto={setPrivacyBlurAutoOnLeave}
          privacyBlurLocked={privacyBlurLocked}
          onTogglePrivacyBlurLocked={togglePrivacyBlurLocked}
          tabCloakPreset={tabCloakPreset}
          onChangeTabCloakPreset={(preset) => {
            setTabCloakPreset(preset);
            try {
              localStorage.setItem('ct_tab_cloak_preset', preset);
            } catch {}
          }}
          tabAutoCloakOnLeave={tabAutoCloakOnLeave}
          onToggleTabAutoCloak={(val) => {
            setTabAutoCloakOnLeave(val);
            try {
              localStorage.setItem('ct_tab_auto_cloak', String(val));
            } catch {}
          }}
        />
      )}
      {!isStoryModeFullscreen && isStaffOrOwner && isWindows11GlobalActive && win11StaffBypass && (
        <button
          type="button"
          onClick={() => {
            setWin11MenuOpen(false);
            setWin11StaffBypass(false);
          }}
          className="fixed bottom-20 md:bottom-4 right-4 z-[2400] px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-lg shadow-sky-600/30 border border-sky-400/40 flex items-center gap-2 transition-all cursor-pointer"
          title="Return to Windows 11 Mode view"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
          <span>Back to Windows 11</span>
        </button>
      )}
    </div>
  );
}

export function LiveComingSoonModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[1500] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-gradient-to-b from-[#14080b] via-[#0d0407] to-black border border-red-950/80 rounded-3xl p-6 sm:p-8 text-center text-white shadow-[0_0_60px_rgba(254,44,85,0.25)] overflow-hidden">
        {/* Glow Effects */}
        <div className="absolute -top-20 -right-20 w-48 h-48 bg-[#FE2C55]/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-48 h-48 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-white rounded-full bg-white/5 hover:bg-white/10 transition-colors"
        >
          <X size={20} />
        </button>

        {/* Pulsing Live Radar / Broadcast Graphic */}
        <div className="relative w-24 h-24 mx-auto mb-4 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border-2 border-[#FE2C55]/30 animate-ping" style={{ animationDuration: '2s' }} />
          <div className="absolute inset-2 rounded-full border border-[#FE2C55]/50 animate-pulse" />
          <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-[#FE2C55] via-red-600 to-pink-500 flex items-center justify-center shadow-lg shadow-[#FE2C55]/40 text-white">
            <LiveBroadcastIcon size={32} />
          </div>
          <span className="absolute -bottom-1 px-2.5 py-0.5 rounded-full bg-black text-[10px] font-black tracking-widest text-[#FE2C55] border border-[#FE2C55]/60 uppercase shadow">
            LIVE
          </span>
        </div>

        <div className="inline-block px-3 py-1 rounded-full bg-[#FE2C55]/15 border border-[#FE2C55]/30 text-[#FE2C55] text-xs font-black uppercase tracking-wider mb-2">
          GalaxyTok Broadcasts
        </div>

        <h3 className="text-2xl font-black tracking-tight text-white mb-2">
          Coming Soon..
        </h3>

        <p className="text-xs text-zinc-400 leading-relaxed mb-6">
          LIVE streaming features are currently in active development. Verified creators, staff, and students will soon be able to start real-time broadcasts, stream gameplay, and chat live!
        </p>

        {/* Feature Preview Pills */}
        <div className="grid grid-cols-2 gap-2 mb-6 text-left">
          <div className="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-[11px] text-zinc-300 flex items-center gap-2">
            <span>🎮</span>
            <span className="font-semibold">Game Streaming</span>
          </div>
          <div className="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-[11px] text-zinc-300 flex items-center gap-2">
            <span>💬</span>
            <span className="font-semibold">Real-Time Chat</span>
          </div>
          <div className="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-[11px] text-zinc-300 flex items-center gap-2">
            <span>🎁</span>
            <span className="font-semibold">Live Reactions</span>
          </div>
          <div className="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-[11px] text-zinc-300 flex items-center gap-2">
            <span>🎙️</span>
            <span className="font-semibold">Classroom Rooms</span>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full py-3.5 bg-gradient-to-r from-[#FE2C55] to-red-600 hover:from-[#e0264a] hover:to-red-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-lg shadow-[#FE2C55]/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
        >
          Back to GalaxyTok
        </button>
      </div>
    </div>
  );
}

function IframeDomainNotice() {
  const [isTargetDomain, setIsTargetDomain] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    try {
      const hostname = window.location.hostname || '';
      const href = window.location.href || '';
      const referrer = document.referrer || '';

      let matched =
        hostname.includes('thegoogleclassroom.github.io') ||
        href.includes('thegoogleclassroom.github.io') ||
        referrer.includes('thegoogleclassroom.github.io');

      if (!matched && window.location.ancestorOrigins) {
        for (let i = 0; i < window.location.ancestorOrigins.length; i++) {
          if (window.location.ancestorOrigins[i].includes('thegoogleclassroom.github.io')) {
            matched = true;
            break;
          }
        }
      }

      // Also support preview testing via query parameter ?iframe_notice=1
      if (!matched && (href.includes('iframe_notice') || window.location.search.includes('iframe_notice'))) {
        matched = true;
      }

      setIsTargetDomain(matched);
    } catch {
      // ignore
    }
  }, []);

  if (!isTargetDomain) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-[99999]"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={() => setIsHovered((prev) => !prev)}
    >
      <motion.div
        layout
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: isHovered ? 1.05 : 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 350, damping: 25 }}
        className={`relative flex items-center shadow-2xl backdrop-blur-xl border border-white/20 transition-all duration-300 cursor-pointer overflow-hidden ${
          isHovered
            ? 'bg-zinc-900/95 text-white rounded-2xl p-4 max-w-sm sm:max-w-md ring-2 ring-violet-500/50 shadow-violet-500/30'
            : 'bg-zinc-900/90 hover:bg-zinc-800 text-fuchsia-400 rounded-full p-3 shadow-lg hover:scale-110 ring-1 ring-zinc-700/60'
        }`}
      >
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-full bg-violet-500/20 flex items-center justify-center text-fuchsia-400 shadow-inner">
            <Info size={22} className={isHovered ? 'animate-pulse' : ''} />
          </div>
        </div>

        {isHovered && (
          <motion.div
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 8 }}
            transition={{ duration: 0.2 }}
            className="ml-3 pr-1 text-sm font-medium leading-relaxed"
          >
            <span>This is being ran in Iframe, enter </span>
            <a
              href="https://windows11-unblocked.pages.dev/#/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-fuchsia-400 hover:text-fuchsia-300 underline font-semibold break-all inline-block"
            >
              https://windows11-unblocked.pages.dev/#/
            </a>
            <span> for more features</span>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}

function CentralProModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { currentUser, setCurrentUser, setShowAuthModal } = useAppStore();
  const [selectedPlan, setSelectedPlan] = useState<'forever' | 'monthly'>('forever');
  const [selectedFont, setSelectedFont] = useState(currentUser?.displayNameFont || 'font-mono tracking-wider text-cyan-400 font-bold');
  const [selectedBanner, setSelectedBanner] = useState(currentUser?.profileBannerUrl || 'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?w=1200&q=80');
  const [explosionKey, setExplosionKey] = useState(0);
  const [copiedCashApp, setCopiedCashApp] = useState(false);
  const [isCashAppHovered, setIsCashAppHovered] = useState(false);
  const [showCopyWarningModal, setShowCopyWarningModal] = useState(false);
  const [submittingConfirmation, setSubmittingConfirmation] = useState(false);

  const isPending = currentUser?.centralProStatus === 'pending';
  const isAlreadyActive = currentUser?.isCentralPro;

  useEffect(() => {
    if (isOpen) {
      setExplosionKey(prev => prev + 1);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const FONTS = [
    { id: '', label: 'Default', style: 'font-sans font-bold' },
    { id: 'font-mono tracking-wider text-cyan-400 font-bold', label: 'Cyber Mono', style: 'font-mono tracking-wider text-cyan-400 font-bold' },
    { id: 'font-serif italic font-extrabold text-amber-300 tracking-wide', label: 'Royal Serif', style: 'font-serif italic font-extrabold text-amber-300 tracking-wide' },
    { id: 'font-mono uppercase font-black tracking-[0.2em] text-blue-400', label: 'Glitch Tech', style: 'font-mono uppercase font-black tracking-[0.2em] text-blue-400' },
    { id: 'italic font-bold tracking-wide text-pink-400', label: 'Neon Script', style: 'italic font-bold tracking-wide text-pink-400' }
  ];

  const BANNERS = [
    { name: 'Deep Space', url: 'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?w=1200&q=80' },
    { name: 'Cyber Matrix', url: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=1200&q=80' },
    { name: 'Synthwave', url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200&q=80' },
    { name: 'Midnight Galaxy', url: 'https://images.unsplash.com/photo-1538370965046-79c0d6907d47?w=1200&q=80' }
  ];

  const handleCopyCashApp = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText('$ZaelLac');
    setCopiedCashApp(true);
    setShowCopyWarningModal(true);
    setTimeout(() => setCopiedCashApp(false), 2500);
  };

  const handleConfirmPayment = async () => {
    if (!currentUser) {
      onClose();
      setShowAuthModal(true);
      return;
    }
    setSubmittingConfirmation(true);
    try {
      await requestCentralProVerification(currentUser, selectedPlan);
      setCurrentUser({
        ...currentUser,
        centralProStatus: 'pending',
        centralProPlan: selectedPlan,
        displayNameFont: selectedFont,
        profileBannerUrl: selectedBanner
      });
    } catch (err) {
      console.error(err);
      alert('Failed to submit payment confirmation. Please try again.');
    } finally {
      setSubmittingConfirmation(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="relative w-full max-w-4xl bg-gradient-to-b from-[#050b18] via-[#091124] to-[#030712] border-2 border-cyan-500/50 rounded-3xl shadow-[0_0_60px_rgba(6,182,212,0.35)] text-white overflow-hidden my-auto max-h-[95vh] flex flex-col"
      >
        {/* Deep Space Background Canvas with Twinkling Stars */}
        <div className="absolute inset-0 pointer-events-none opacity-40">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl animate-pulse" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-cyan-500/20 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '2s' }} />
          {Array.from({ length: 30 }).map((_, i) => (
            <div 
              key={i} 
              className="absolute w-1 h-1 bg-white rounded-full animate-ping"
              style={{
                top: `${(i * 17) % 95}%`,
                left: `${(i * 23) % 95}%`,
                animationDuration: `${2 + (i % 4)}s`,
                opacity: 0.3 + ((i % 5) * 0.15)
              }}
            />
          ))}
        </div>

        {/* Modal Top Bar */}
        <div className="relative z-20 flex items-center justify-between px-6 py-4 border-b border-cyan-500/30 bg-[#050b18]/80 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-400 via-blue-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-500/30">
              <Rocket size={18} className="text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-purple-300 via-fuchsia-200 to-cyan-200">
                  GALAXYPRO
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-500/20 text-purple-200 border border-purple-400/40">
                  COSMIC PASS
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">Exclusive Profiles, Banners & Verified Super-Powers</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setExplosionKey(k => k + 1)}
              className="px-2.5 py-1.5 text-xs font-bold text-purple-200 bg-purple-950/60 hover:bg-purple-900/60 border border-purple-500/30 rounded-xl flex items-center gap-1.5 transition-colors"
              title="Re-play Galaxy Blast"
            >
              <Sparkles size={13} className="text-purple-300" />
              <span>Blast GT</span>
            </button>
            <button 
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="relative z-10 flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          
          {/* 1. GT BLOWING UP ANIMATION + SPACESHIP HOVERING WITH FIRE ANIMATION */}
          <div className="relative overflow-hidden rounded-2xl border border-cyan-500/40 bg-gradient-to-b from-blue-950/60 via-slate-950/90 to-black p-6 flex flex-col items-center justify-center min-h-[220px]">
            {/* Blue CT Shockwaves & Shard Explosions */}
            <AnimatePresence mode="wait">
              <div key={explosionKey} className="absolute inset-0 flex items-center justify-center pointer-events-none">
                {/* Concentric Shockwave Rings */}
                <motion.div 
                  initial={{ scale: 0.2, opacity: 1 }}
                  animate={{ scale: [0.2, 1.8, 3.2], opacity: [1, 0.7, 0] }}
                  transition={{ duration: 1.4, ease: "easeOut" }}
                  className="absolute w-44 h-44 rounded-full border-2 border-cyan-400 shadow-[0_0_50px_#00e5ff]"
                />
                <motion.div 
                  initial={{ scale: 0.2, opacity: 0.9 }}
                  animate={{ scale: [0.2, 2.2, 4], opacity: [0.9, 0.5, 0] }}
                  transition={{ duration: 1.6, delay: 0.1, ease: "easeOut" }}
                  className="absolute w-44 h-44 rounded-full border border-blue-500 shadow-[0_0_60px_#3b82f6]"
                />
                {/* 16 Radiating Blue Spark Shards */}
                {Array.from({ length: 16 }).map((_, i) => {
                  const angle = (i * 360) / 16;
                  const rad = (angle * Math.PI) / 180;
                  const dist = 140;
                  const x = Math.cos(rad) * dist;
                  const y = Math.sin(rad) * dist;
                  return (
                    <motion.div
                      key={i}
                      initial={{ x: 0, y: 0, scale: 1.2, opacity: 1 }}
                      animate={{ x, y, scale: 0, opacity: 0 }}
                      transition={{ duration: 1.2, ease: "easeOut" }}
                      className="absolute w-3 h-3 rounded-full bg-cyan-300 shadow-[0_0_12px_#00f0ff]"
                    />
                  );
                })}
                {/* Flash of Blue Light */}
                <motion.div
                  initial={{ opacity: 0.8 }}
                  animate={{ opacity: 0 }}
                  transition={{ duration: 0.7 }}
                  className="absolute inset-0 bg-blue-500/25 pointer-events-none"
                />
              </div>
            </AnimatePresence>

            {/* GT Logo Detonation Display */}
            <div className="relative z-10 flex flex-col items-center mb-3">
              <motion.div 
                key={`ct-emblem-${explosionKey}`}
                initial={{ scale: 0.4, opacity: 0.6, rotate: -8 }}
                animate={{ scale: [0.4, 1.25, 1], opacity: 1, rotate: [0, 4, 0] }}
                transition={{ duration: 0.8, ease: "easeOut" }}
                className="relative flex items-center justify-center"
              >
                <span className="text-4xl sm:text-5xl font-black tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-purple-400 via-fuchsia-300 to-cyan-300 drop-shadow-[0_0_25px_rgba(168,85,247,0.9)]">
                  GT
                </span>
                <span className="absolute -top-1 -right-7 text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-gradient-to-r from-purple-500 to-cyan-500 text-white shadow-lg shadow-purple-500/50">
                  V3
                </span>
              </motion.div>
              <p className="text-[11px] font-mono tracking-widest text-purple-200/80 uppercase mt-1">
                SYSTEM OVERLOAD • GALAXYTOK PRIME
              </p>
            </div>

            {/* SPACESHIP IN SPACE HOVERING WITH FIRE ANIMATIONS AT BOTTOM */}
            <div className="relative z-10 mt-2 flex flex-col items-center">
              <motion.div
                animate={{ 
                  y: [-6, 6, -6],
                  rotate: [-1.2, 1.2, -1.2]
                }}
                transition={{ 
                  duration: 3.6, 
                  repeat: Infinity, 
                  ease: "easeInOut" 
                }}
                className="relative flex flex-col items-center"
              >
                {/* Spaceship Vector Graphic */}
                <svg width="84" height="64" viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg" className="drop-shadow-[0_0_15px_rgba(6,182,212,0.7)]">
                  {/* Outer Wings */}
                  <path d="M10 65 L45 20 L55 20 L90 65 L75 65 L55 45 L45 45 L25 65 Z" fill="#0f172a" stroke="#06b6d4" strokeWidth="2" />
                  {/* Wing Cannons / Energy Conduits */}
                  <line x1="20" y1="65" x2="20" y2="40" stroke="#38bdf8" strokeWidth="2.5" />
                  <line x1="80" y1="65" x2="80" y2="40" stroke="#38bdf8" strokeWidth="2.5" />
                  {/* Cockpit Hull */}
                  <path d="M50 8 L64 45 L50 68 L36 45 Z" fill="#1e293b" stroke="#38bdf8" strokeWidth="2" />
                  {/* Cockpit Canopy Glass Glow */}
                  <ellipse cx="50" cy="34" rx="8" ry="16" fill="#06b6d4" opacity="0.85" />
                  <ellipse cx="49" cy="30" rx="4" ry="9" fill="#ffffff" opacity="0.7" />
                  {/* Dual Thruster Nozzles at Bottom */}
                  <rect x="40" y="66" width="7" height="6" rx="1.5" fill="#334155" stroke="#06b6d4" strokeWidth="1" />
                  <rect x="53" y="66" width="7" height="6" rx="1.5" fill="#334155" stroke="#06b6d4" strokeWidth="1" />
                </svg>

                {/* ANIMATED FIRE THRUSTER FLAMES AT THE BOTTOM OF THE SHIP */}
                <div className="flex items-start justify-center gap-3.5 -mt-1">
                  {/* Left Thruster Flame */}
                  <div className="relative flex flex-col items-center">
                    {/* Outer Fiery Orange Flame */}
                    <motion.div
                      animate={{
                        scaleY: [1.1, 1.7, 0.95, 1.6, 1.1],
                        scaleX: [0.9, 1.15, 0.95, 1.1, 0.9],
                        opacity: [0.85, 1, 0.75, 1, 0.85]
                      }}
                      transition={{ duration: 0.35, repeat: Infinity, ease: "easeInOut" }}
                      className="w-3.5 h-7 bg-gradient-to-b from-yellow-300 via-orange-500 to-red-600 rounded-b-full filter blur-[1px] origin-top shadow-[0_0_15px_#f97316]"
                    />
                    {/* Inner Intense Cyan/White Plasma Core */}
                    <motion.div
                      animate={{
                        scaleY: [1, 1.45, 0.85, 1.35, 1],
                        opacity: [0.9, 1, 0.8, 1, 0.9]
                      }}
                      transition={{ duration: 0.25, repeat: Infinity, ease: "linear" }}
                      className="absolute top-0 w-1.5 h-4 bg-gradient-to-b from-white via-cyan-200 to-blue-400 rounded-b-full origin-top shadow-[0_0_8px_#00f0ff]"
                    />
                    {/* Dropping Fire Sparks */}
                    <motion.div
                      animate={{ y: [0, 16], opacity: [0.9, 0], scale: [1, 0.2] }}
                      transition={{ duration: 0.5, repeat: Infinity, ease: "easeIn" }}
                      className="absolute top-5 w-1 h-1 rounded-full bg-yellow-300"
                    />
                  </div>

                  {/* Right Thruster Flame */}
                  <div className="relative flex flex-col items-center">
                    {/* Outer Fiery Orange Flame */}
                    <motion.div
                      animate={{
                        scaleY: [1.15, 1.6, 1, 1.7, 1.15],
                        scaleX: [1, 0.9, 1.1, 0.95, 1],
                        opacity: [0.9, 0.8, 1, 0.85, 0.9]
                      }}
                      transition={{ duration: 0.38, repeat: Infinity, ease: "easeInOut", delay: 0.05 }}
                      className="w-3.5 h-7 bg-gradient-to-b from-yellow-300 via-orange-500 to-red-600 rounded-b-full filter blur-[1px] origin-top shadow-[0_0_15px_#f97316]"
                    />
                    {/* Inner Intense Cyan/White Plasma Core */}
                    <motion.div
                      animate={{
                        scaleY: [0.9, 1.4, 1, 1.3, 0.9],
                        opacity: [0.85, 1, 0.9, 1, 0.85]
                      }}
                      transition={{ duration: 0.28, repeat: Infinity, ease: "linear", delay: 0.05 }}
                      className="absolute top-0 w-1.5 h-4 bg-gradient-to-b from-white via-cyan-200 to-blue-400 rounded-b-full origin-top shadow-[0_0_8px_#00f0ff]"
                    />
                    {/* Dropping Fire Sparks */}
                    <motion.div
                      animate={{ y: [0, 16], opacity: [0.9, 0], scale: [1, 0.2] }}
                      transition={{ duration: 0.45, repeat: Infinity, ease: "easeIn", delay: 0.15 }}
                      className="absolute top-5 w-1 h-1 rounded-full bg-orange-300"
                    />
                  </div>
                </div>
              </motion.div>
            </div>
          </div>

          {/* 2. THE SCREEN: FULL PREVIEW OF THEIR PROFILE WITH NEW FEATURES */}
          <div className="rounded-2xl border-2 border-cyan-500/50 bg-[#070e1e]/90 p-5 shadow-2xl relative overflow-hidden">
            {/* Screen Cyber HUD Corner Accents */}
            <div className="absolute top-2 left-2 text-[9px] font-mono text-purple-300 tracking-widest uppercase flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-purple-400 animate-ping" />
              LIVE SCREEN PREVIEW • GALAXYPRO ENGINE
            </div>
            <div className="absolute top-2 right-2 text-[9px] font-mono text-cyan-400 tracking-widest uppercase">
              FEED RESILIENT [VIP]
            </div>

            {/* Profile Banner Preview */}
            <div className="mt-6 relative h-28 rounded-xl overflow-hidden border border-cyan-400/30 group">
              <img 
                src={selectedBanner} 
                alt="Banner Preview" 
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />
              <div className="absolute bottom-2 left-3 text-[10px] font-black uppercase tracking-wider text-cyan-300 bg-black/60 px-2 py-0.5 rounded backdrop-blur-sm border border-cyan-500/40">
                🌌 Background Profile Banner
              </div>
            </div>

            {/* Banner Quick Switcher Chips */}
            <div className="flex gap-2 mt-2 overflow-x-auto pb-1 items-center">
              <span className="text-[10px] text-zinc-400 font-bold shrink-0">Switch Banner:</span>
              {BANNERS.map(b => (
                <button
                  key={b.name}
                  onClick={() => setSelectedBanner(b.url)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 transition-all ${
                    selectedBanner === b.url 
                      ? 'bg-cyan-500 text-black shadow-md shadow-cyan-500/30 font-black' 
                      : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                  }`}
                >
                  {b.name}
                </button>
              ))}
            </div>

            {/* Profile User Info Preview */}
            <div className="mt-4 flex flex-col sm:flex-row items-center sm:items-start gap-4 p-3 bg-black/40 rounded-xl border border-white/10">
              <div className="relative shrink-0">
                <img 
                  src={currentUser?.avatarUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150'} 
                  alt="Avatar" 
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.5)]"
                />
                <div className="absolute -bottom-1 -right-1">
                  <CentralProBadge />
                </div>
              </div>

              <div className="flex-1 min-w-0 text-center sm:text-left">
                <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                  <h3 className={`text-xl truncate ${selectedFont}`}>
                    {currentUser?.username || 'CosmicPilot'}
                  </h3>
                  <CentralProBadge />
                </div>
                <p className="text-xs text-zinc-400 font-mono mt-0.5">
                  @{currentUser?.handle || 'pilot'} • GalaxyPro Member 🚀
                </p>
                <p className="text-xs text-zinc-300 mt-1 line-clamp-1">
                  {currentUser?.bio || 'Living in deep space. GalaxyPro gives me cosmic powers!'}
                </p>
              </div>
            </div>

            {/* Multiple Display Name Fonts Switcher Strip */}
            <div className="mt-4">
              <label className="block text-[11px] font-bold text-cyan-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Sparkles size={12} /> Choose Display Name Font Style:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {FONTS.map(f => (
                  <button
                    key={f.id}
                    onClick={() => setSelectedFont(f.id)}
                    className={`p-2 rounded-xl border text-left transition-all ${
                      selectedFont === f.id
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300 shadow-sm shadow-cyan-500/30'
                        : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    <p className="text-[10px] text-zinc-500 font-bold">{f.label}</p>
                    <p className={`text-xs truncate mt-0.5 ${f.id || 'font-sans'}`}>
                      {currentUser?.username || 'GalaxyPilot'}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* GalaxyPro Perks List Breakdown */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-4 border-t border-cyan-500/20">
              <div className="flex items-start gap-2 p-2 bg-white/5 rounded-xl">
                <Check size={16} className="text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-white">Background Profile Banner</p>
                  <p className="text-[10px] text-zinc-400">Custom panoramic space art across your profile.</p>
                </div>
              </div>
              <div className="flex items-start gap-2 p-2 bg-white/5 rounded-xl">
                <Check size={16} className="text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-white">Multiple Display Name Fonts</p>
                  <p className="text-[10px] text-zinc-400">Cyber, Serif, Glitch, Script styling on profile & posts.</p>
                </div>
              </div>
              <div className="flex items-start gap-2 p-2 bg-white/5 rounded-xl">
                <Check size={16} className="text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-white">Everything In Verified Perks</p>
                  <p className="text-[10px] text-zinc-400">HD uploads, long captions, boost, VIP themes unlocked!</p>
                </div>
              </div>
              <div className="flex items-start gap-2 p-2 bg-white/5 rounded-xl">
                <Check size={16} className="text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-white">Exclusive GalaxyPro Badge</p>
                  <p className="text-[10px] text-zinc-400">Cooler cosmic rocket badge instead of standard checkmark.</p>
                </div>
              </div>
            </div>
          </div>

          {/* 3. PRICING CARDS */}
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400 mb-2">Select Your Plan:</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Pay Forever Cost: $1 */}
              <div 
                onClick={() => setSelectedPlan('forever')}
                className={`p-4 rounded-2xl border-2 cursor-pointer transition-all relative overflow-hidden ${
                  selectedPlan === 'forever' 
                    ? 'border-cyan-400 bg-gradient-to-br from-cyan-950/70 via-blue-950/60 to-indigo-950/80 shadow-lg shadow-cyan-500/25' 
                    : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
                }`}
              >
                <div className="absolute top-2 right-2 px-2 py-0.5 bg-gradient-to-r from-amber-400 to-yellow-500 text-black text-[9px] font-black rounded-full uppercase tracking-wider">
                  BEST VALUE
                </div>
                <p className="text-xs font-bold text-cyan-300 uppercase tracking-wider">Pay Forever</p>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-3xl font-black text-white">$1</span>
                  <span className="text-xs text-zinc-400 font-semibold">one-time / lifetime</span>
                </div>
                <p className="text-[11px] text-zinc-300 mt-2">
                  Pay once and keep GalaxyPro perks permanently. Never renews.
                </p>
              </div>

              {/* Monthly Cost: $0.50 */}
              <div 
                onClick={() => setSelectedPlan('monthly')}
                className={`p-4 rounded-2xl border-2 cursor-pointer transition-all relative overflow-hidden ${
                  selectedPlan === 'monthly' 
                    ? 'border-cyan-400 bg-gradient-to-br from-cyan-950/70 via-blue-950/60 to-indigo-950/80 shadow-lg shadow-cyan-500/25' 
                    : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
                }`}
              >
                <p className="text-xs font-bold text-cyan-300 uppercase tracking-wider">Monthly Pass</p>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-3xl font-black text-white">$0.50</span>
                  <span className="text-xs text-zinc-400 font-semibold">/ month</span>
                </div>
                <p className="text-[11px] text-zinc-300 mt-2">
                  Affordable monthly pass. Cancel or renew whenever you want.
                </p>
              </div>
            </div>
          </div>

          {/* 4. "Cash App: $ZaelLac" (Greyish block, hover mouse over to fade out and reveal censored stuff) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-300 flex items-center gap-1.5">
                <span>Payment Destination:</span>
                <span className="text-[10px] text-zinc-500">(Hover grey block to uncover)</span>
              </span>
              <span className="text-[10px] text-emerald-400 font-bold">Verified Cashtag</span>
            </div>

            {/* THE GREYISH CENSORED CASH APP BLOCK (Smooth Hover Fade + Copy on Click) */}
            <div 
              onMouseEnter={() => setIsCashAppHovered(true)}
              onMouseLeave={() => setIsCashAppHovered(false)}
              onClick={handleCopyCashApp}
              className="group relative overflow-hidden rounded-2xl bg-zinc-800/90 border border-zinc-700/80 p-4 transition-all duration-300 shadow-xl cursor-pointer hover:border-emerald-500/50"
              title="Click or hover to reveal & copy $ZaelLac"
            >
              {/* Uncensored Inner Content */}
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#00D632] flex items-center justify-center text-white font-black text-xl shadow-lg shadow-[#00D632]/30 shrink-0">
                    $
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-black text-white tracking-wide">
                        Cash App: <span className="text-[#00D632] font-black">$ZaelLac</span>
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      Send {selectedPlan === 'forever' ? '$1.00' : '$0.50'} • Include your username in the note
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyCashApp}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition-colors shadow-md shadow-emerald-600/30 shrink-0 z-20"
                >
                  {copiedCashApp ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedCashApp ? 'Copied $ZaelLac' : 'Copy'}</span>
                </button>
              </div>

              {/* The Greyish Cover Block (Fades out when hovered or clicked) */}
              <div 
                className={`absolute inset-0 bg-zinc-700/95 dark:bg-zinc-800/95 backdrop-blur-sm flex items-center justify-center select-none z-10 border border-zinc-600 pointer-events-none transition-opacity duration-300 ease-out ${
                  isCashAppHovered ? 'opacity-0' : 'opacity-100 group-hover:opacity-0'
                }`}
              >
                <div className="flex items-center gap-2 text-zinc-300 font-bold text-xs tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <span>🔒 Hover cursor here to reveal Cash App</span>
                </div>
              </div>
            </div>
          </div>

          {/* Copy Warning Modal: Username in Note Notice */}
          {showCopyWarningModal && (
            <div className="fixed inset-0 z-[1400] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200">
              <div className="bg-zinc-950 border-2 border-amber-500/80 rounded-3xl p-6 max-w-md w-full shadow-[0_0_50px_rgba(245,158,11,0.35)] text-center relative overflow-hidden">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto mb-4 border border-amber-500/40">
                  <AlertTriangle size={32} className="animate-bounce" />
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/30">
                  CRITICAL CASH APP REQUIREMENT
                </span>
                <h3 className="text-lg font-black text-white mt-3 mb-2">
                  Payment Note Requirement
                </h3>
                <div className="p-4 bg-red-950/60 border-2 border-red-500/80 rounded-2xl my-3 text-red-200 text-sm font-black leading-relaxed shadow-lg shadow-red-950/50">
                  "Make a note saying your username in galaxytok, to confirm your purchase, if not THERE ARE NO REFUNDS!!"
                </div>
                <p className="text-xs text-zinc-400 mb-5 leading-relaxed">
                  Cashtag <span className="text-emerald-400 font-bold">$ZaelLac</span> has been copied. In Cash App, make sure to write <span className="text-cyan-300 font-bold">@{currentUser?.handle || 'your_username'}</span> in the note field before sending payment.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCopyWarningModal(false)}
                  className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-600 hover:to-yellow-700 text-black font-black uppercase tracking-wider text-xs rounded-xl shadow-lg shadow-amber-500/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  I Understand & Will Include Note
                </button>
              </div>
            </div>
          )}

          {/* Purchase Confirmation Flow */}
          <div className="pt-2">
            {isAlreadyActive ? (
              <div className="p-4 rounded-2xl bg-purple-950/40 border border-purple-400/50 text-center space-y-1">
                <div className="flex items-center justify-center gap-2 text-purple-200 font-black text-sm">
                  <Sparkles size={16} className="text-purple-300" />
                  <span>Your GalaxyPro Membership is Active!</span>
                </div>
                <p className="text-xs text-zinc-400">
                  You have all cosmic perks, banners, fonts, and the exclusive rocket badge unlocked.
                </p>
              </div>
            ) : isPending ? (
              <div className="p-5 rounded-2xl bg-gradient-to-b from-amber-950/40 to-zinc-950 border-2 border-amber-500/50 text-center space-y-2 shadow-xl shadow-amber-500/10 animate-in fade-in">
                <div className="flex items-center justify-center gap-2 text-amber-400 font-black text-base">
                  <div className="w-3 h-3 rounded-full bg-amber-400 animate-ping" />
                  <span>Confirming If you paid</span>
                </div>
                <p className="text-xs text-zinc-400 font-mono font-medium">
                  This might take an hour or even days
                </p>
                <div className="p-3 bg-black/40 rounded-xl border border-white/10 text-[11px] text-zinc-400 max-w-md mx-auto text-left space-y-1 mt-2">
                  <p className="font-bold text-amber-300 flex items-center gap-1.5">
                    <span>🚨 Priority Support Verification Ticket</span>
                  </p>
                  <p>• Staff and owners have been notified for priority support to review your transaction.</p>
                  <p>• They are checking Cash App (<span className="text-emerald-400 font-bold">$ZaelLac</span>) for <span className="font-mono text-cyan-300">@{currentUser?.handle}</span> in the note.</p>
                  <p>• If confirmed, you will receive a welcome notification and your perks will unlock immediately!</p>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleConfirmPayment}
                  disabled={submittingConfirmation}
                  className="w-full py-4 bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:opacity-95 text-white font-black text-sm tracking-wider uppercase rounded-2xl shadow-[0_0_30px_rgba(6,182,212,0.4)] flex items-center justify-center gap-2 transition-transform active:scale-[0.98] disabled:opacity-50"
                >
                  <Rocket size={18} />
                  <span>
                    {submittingConfirmation
                      ? 'Submitting Confirmation...'
                      : `I Paid / Confirm Purchase (${selectedPlan === 'forever' ? '$1 Forever' : '$0.50 Monthly'})`}
                  </span>
                </button>
                <p className="text-[11px] text-zinc-500 text-center">
                  Click after sending Cash App with your username in the note. Admins will verify your payment.
                </p>
              </div>
            )}
          </div>

        </div>
      </motion.div>
    </div>
  );
}

function GitHubUpdateBanner() {
  const [updateReady, setUpdateReady] = useState(false);
  const [countdown, setCountdown] = useState(8);
  const checkingRef = useRef(false);
  const detectedRef = useRef(false);

  useEffect(() => {
    const getEntryBundleFilename = (docText?: string): { jsPath: string | null; cssPath: string | null; jsName: string | null } => {
      if (!docText) {
        const scripts = Array.from(document.querySelectorAll('script[type="module"][src]')) as HTMLScriptElement[];
        for (const s of scripts) {
          const src = s.getAttribute('src') || '';
          const m = src.match(/(index-[A-Za-z0-9_-]+\.js)/);
          if (m) {
            return { jsPath: src, cssPath: null, jsName: m[1] };
          }
        }
        return { jsPath: null, cssPath: null, jsName: null };
      }

      const jsMatch = docText.match(/<script[^>]+type=["']module["'][^>]+src=["']([^"']*?(index-[A-Za-z0-9_-]+\.js)[^"']*)["']/i)
        || docText.match(/src=["']([^"']*?(index-[A-Za-z0-9_-]+\.js)[^"']*)["']/i);
      const cssMatch = docText.match(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']*?index-[A-Za-z0-9_-]+\.css[^"']*)["']/i)
        || docText.match(/href=["']([^"']*?index-[A-Za-z0-9_-]+\.css[^"']*)["']/i);

      return {
        jsPath: jsMatch ? jsMatch[1] : null,
        cssPath: cssMatch ? cssMatch[1] : null,
        jsName: jsMatch ? jsMatch[2] : null,
      };
    };

    const current = getEntryBundleFilename();
    // Only poll when running a built production / GitHub Pages bundle (not Vite dev main.tsx)
    if (!current.jsName) return;

    const verifyAssetLive = async (assetPath: string): Promise<boolean> => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const resolved = new URL(assetPath, window.location.href);
        resolved.searchParams.set('__upd_verify', String(Date.now()));
        const res = await fetch(resolved.href, { cache: 'no-store', signal: controller.signal });
        if (!res.ok) return false;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        // GitHub Pages serves text/html for 404 fallback pages if bundle is still uploading
        if (ct.includes('text/html')) return false;
        const text = await res.text();
        if (!text || text.trim().startsWith('<!doctype') || text.trim().startsWith('<html')) {
          return false;
        }
        return true;
      } catch {
        return false;
      } finally {
        clearTimeout(timeout);
      }
    };

    const checkForRelease = async () => {
      if (checkingRef.current || detectedRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      checkingRef.current = true;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const basePath = window.location.pathname.endsWith('.html') || window.location.pathname.endsWith('/')
          ? window.location.pathname
          : `${window.location.pathname}/`;
        const checkUrl = new URL(basePath || './', window.location.origin);
        checkUrl.searchParams.set('__gh_check', String(Date.now()));

        const res = await fetch(checkUrl.href, { cache: 'no-store', signal: controller.signal });
        if (!res.ok) return;
        const html = await res.text();
        if (!html || !html.includes('<div id="root">')) return;

        const remote = getEntryBundleFilename(html);
        if (!remote.jsName || !remote.jsPath || remote.jsName === current.jsName) {
          return;
        }

        // Verify that the newly built JS (and CSS if present) actually finished deploying to GitHub Pages
        const jsReady = await verifyAssetLive(remote.jsPath);
        if (!jsReady) return;

        if (remote.cssPath) {
          const cssReady = await verifyAssetLive(remote.cssPath);
          if (!cssReady) return;
        }

        detectedRef.current = true;
        setUpdateReady(true);
      } catch {
        // Ignore transient network errors
      } finally {
        clearTimeout(timeout);
        checkingRef.current = false;
      }
    };

    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReleaseCheck = (delayMs = 2500) => {
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        void checkForRelease();
      }, delayMs);
    };

    const initialTimer = setTimeout(checkForRelease, 8000);
    const interval = setInterval(checkForRelease, 45000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        scheduleReleaseCheck(2500);
      }
    };
    const onOnline = () => {
      scheduleReleaseCheck(2500);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);

    return () => {
      if (settleTimer) clearTimeout(settleTimer);
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  useEffect(() => {
    if (!updateReady) return;
    if (countdown <= 0) {
      window.location.reload();
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [updateReady, countdown]);

  if (!updateReady) return null;

  return (
    <div className="fixed top-0 left-0 right-0 z-[99999] bg-black text-white border-b border-zinc-800 shadow-2xl px-4 py-2.5 flex flex-wrap items-center justify-center gap-3 text-center">
      <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
        <RefreshCw size={15} className="text-emerald-400 animate-spin shrink-0" />
        <span>
          New site update has arrived! Refreshing the page for everyone in{' '}
          <span className="text-emerald-400 font-black tabular-nums">{countdown}s</span>...
        </span>
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="px-3 py-1 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
      >
        Refresh Now
      </button>
    </div>
  );
}

function QualityComparisonModal({
  currentMode,
  onSelect,
  onClose,
}: {
  currentMode: 'low' | 'high' | null;
  onSelect: (mode: 'low' | 'high') => void;
  onClose: () => void;
}) {
  const [previewWiggleCount, setPreviewWiggleCount] = useState(0);

  return (
    <div className="fixed inset-0 z-[99990] bg-black/85 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-zinc-950 border border-zinc-800 rounded-3xl p-5 sm:p-8 text-white shadow-2xl my-auto">
        {currentMode !== null && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
            title="Close"
          >
            <X size={20} />
          </button>
        )}

        <div className="text-center max-w-2xl mx-auto mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-xs font-bold text-zinc-300 mb-3">
            <Sliders size={14} className="text-pink-500" />
            <span>Choose Your Experience</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Low Quality vs High Quality
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1.5">
            Compare performance and visual physics below. You can change this anytime from the top bar or sidebar.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {/* LOW QUALITY CARD */}
          <div
            className={`relative rounded-2xl border p-5 flex flex-col justify-between bg-zinc-900/95 transition-colors ${
              currentMode === 'low' ? 'border-emerald-500 ring-2 ring-emerald-500/30' : 'border-zinc-800 hover:border-zinc-700'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Zap size={20} />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-white">Low Quality</h3>
                    <p className="text-[11px] font-semibold text-emerald-400">Speed & Zero-Lag Mode</p>
                  </div>
                </div>
                {currentMode === 'low' && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black uppercase">
                    Active
                  </span>
                )}
              </div>

              {/* Static Preview Box */}
              <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-3.5 mb-4">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-2">
                  <span>Live Preview</span>
                  <span>No Wiggy Physics</span>
                </div>
                <div className="flex items-center gap-3 p-2.5 rounded-lg bg-zinc-900 border border-zinc-800">
                  <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center text-white font-black text-sm shrink-0">
                    GT
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">Flat, Instant Response</p>
                    <p className="text-[10px] text-zinc-400 truncate">No wobble • No blur • Lightweight</p>
                  </div>
                </div>
              </div>

              <ul className="space-y-2 text-xs text-zinc-300 mb-5">
                <li className="flex items-start gap-2">
                  <Check size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Wiggy physics OFF</strong> — cards & buttons stay crisp with zero bounce or wobble.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>No heavy blur</strong> — removes backdrop-blur & ambient glow shaders.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Maximum FPS</strong> — best for Chromebooks, older devices & smooth calls/chat.</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => onSelect('low')}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider transition-colors cursor-pointer"
            >
              Choose Low Quality
            </button>
          </div>

          {/* HIGH QUALITY CARD */}
          <div
            className={`relative rounded-2xl border p-5 flex flex-col justify-between bg-gradient-to-b from-zinc-900 via-zinc-900 to-[#160a24] overflow-hidden transition-all ${
              currentMode === 'high' ? 'border-purple-500 ring-2 ring-purple-500/30' : 'border-purple-500/40 hover:border-purple-500'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-600 via-fuchsia-500 to-cyan-400 flex items-center justify-center text-white shadow-lg shadow-purple-500/30">
                    <Sparkles size={20} />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-white">High Quality</h3>
                    <p className="text-[11px] font-semibold text-purple-300">Wiggy Physics & Full FX</p>
                  </div>
                </div>
                {currentMode === 'high' && (
                  <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[10px] font-black uppercase">
                    Active
                  </span>
                )}
              </div>

              {/* Interactive Wiggy Physics Preview Box */}
              <MotionConfig reducedMotion="never">
                <div className="rounded-xl bg-black/70 border border-purple-500/30 p-3.5 mb-4">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-purple-300 mb-2">
                    <span>Live Preview (Hover / Tap)</span>
                    <span>Wiggy Physics ON</span>
                  </div>
                  <motion.div
                    key={previewWiggleCount}
                    initial={{ scale: 0.94, rotate: -2 }}
                    animate={{ scale: 1, rotate: 0 }}
                    whileHover={{ scale: 1.04, rotate: -1.5, y: -3 }}
                    whileTap={{ scale: 0.93, rotate: 2 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 14 }}
                    onClick={() => setPreviewWiggleCount((c) => c + 1)}
                    className="flex items-center gap-3 p-2.5 rounded-lg bg-gradient-to-r from-purple-600/25 via-fuchsia-600/20 to-cyan-500/25 border border-purple-400/40 cursor-pointer select-none shadow-lg shadow-purple-500/15"
                  >
                    <motion.div
                      animate={{ y: [-2, 2, -2], rotate: [-2, 2, -2] }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                      className="w-9 h-9 rounded-lg bg-gradient-to-tr from-purple-600 to-cyan-400 flex items-center justify-center text-white font-black text-sm shrink-0 shadow-md"
                    >
                      GT
                    </motion.div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white truncate">Springy & Wiggy Motion!</p>
                      <p className="text-[10px] text-pink-200/80 truncate">Click or hover me to test wiggle physics</p>
                    </div>
                  </motion.div>
                </div>
              </MotionConfig>

              <ul className="space-y-2 text-xs text-zinc-300 mb-5">
                <li className="flex items-start gap-2">
                  <Sparkles size={14} className="text-pink-400 shrink-0 mt-0.5" />
                  <span><strong>Wiggy physics ON</strong> — elastic spring bounce, card tilt & tactile squash-and-stretch.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Sparkles size={14} className="text-pink-400 shrink-0 mt-0.5" />
                  <span><strong>Glassmorphism & Glow</strong> — frosted blur panels, ambient gradients & holographic shimmer.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Sparkles size={14} className="text-pink-400 shrink-0 mt-0.5" />
                  <span><strong>Full FX & Particles</strong> — floating notes, spinning discs & smooth spring transitions.</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => onSelect('high')}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FE2C55] via-pink-600 to-purple-600 hover:opacity-95 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-pink-500/30 transition-transform hover:scale-[1.02] active:scale-[0.97] cursor-pointer"
            >
              Choose High Quality
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SiteShutdownOverlay({
  mode,
  expectedPin,
  onUnlock,
}: {
  mode: 'invited' | 'full';
  expectedPin: string;
  onUnlock: () => void;
}) {
  const [pinAttempt, setPinAttempt] = useState('');
  const [showPinText, setShowPinText] = useState(false);
  const [pinError, setPinError] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expectedPin || pinAttempt.trim() !== expectedPin) {
      setPinError(true);
      setTimeout(() => setPinError(false), 1800);
      return;
    }
    onUnlock();
  };

  return (
    <div className="flex-1 relative bg-black flex items-center justify-center p-4 overflow-hidden">
      {/* Background: Looping Right-to-Left Roblox 2-Player Ban Hammer Chase */}
      <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden flex items-center">
        {/* Subtle dark Roblox baseplate track across center */}
        <div className="relative w-full h-56 flex items-end">
          <div className="absolute bottom-6 left-0 right-0 h-[2px] bg-zinc-800/80" />
          <div
            className="absolute bottom-2 left-0 right-0 h-4 opacity-30"
            style={{
              backgroundImage: 'radial-gradient(circle, #52525b 1.5px, transparent 1.5px)',
              backgroundSize: '20px 10px'
            }}
          />

          {/* Two Roblox Blocky Players Running Right -> Left in Loop */}
          <div className="animate-roblox-chase flex items-end gap-16 sm:gap-24 pb-6">
            {/* PLAYER 1 (Ahead / Left): Classic Roblox Noob running away */}
            <div className="relative flex flex-col items-center animate-roblox-bob-fast">
              {/* Speed lines behind noob */}
              <div className="absolute -right-10 top-6 flex flex-col gap-1.5 opacity-60">
                <span className="block w-8 h-0.5 bg-zinc-400 rounded-full" />
                <span className="block w-5 h-0.5 bg-zinc-500 rounded-full translate-x-2" />
                <span className="block w-7 h-0.5 bg-zinc-400 rounded-full" />
              </div>

              <svg width="84" height="118" viewBox="0 0 84 118" className="overflow-visible drop-shadow-[0_0_16px_rgba(245,205,48,0.22)]">
                {/* Back Arm (Yellow) */}
                <g style={{ transformOrigin: '42px 46px' }} className="animate-roblox-limb-b">
                  <rect x="34" y="42" width="16" height="36" rx="3" fill="#D4AE22" stroke="#18181b" strokeWidth="2.5" />
                </g>
                {/* Back Leg (Green) */}
                <g style={{ transformOrigin: '42px 76px' }} className="animate-roblox-limb-a">
                  <rect x="34" y="74" width="17" height="38" rx="3" fill="#3B7A3B" stroke="#18181b" strokeWidth="2.5" />
                </g>
                {/* Torso (Classic Roblox Blue) */}
                <rect x="26" y="40" width="32" height="36" rx="4" fill="#0D69AC" stroke="#18181b" strokeWidth="2.5" />
                {/* Head (Classic Roblox Yellow Blocky Cylinder) */}
                <rect x="25" y="10" width="34" height="30" rx="7" fill="#F5CD30" stroke="#18181b" strokeWidth="2.5" />
                {/* Classic Roblox Stud on top of head */}
                <rect x="35" y="5" width="14" height="6" rx="2" fill="#E5BE25" stroke="#18181b" strokeWidth="2" />
                {/* Panicked Face looking LEFT */}
                <ellipse cx="32" cy="22" rx="2.4" ry="3.2" fill="#18181b" />
                <ellipse cx="42" cy="22" rx="2.4" ry="3.2" fill="#18181b" />
                <ellipse cx="36" cy="31" rx="3.4" ry="4" fill="#18181b" />
                {/* Sweat Drop */}
                <path d="M54 14 C57 18, 57 22, 54 22 C51 22, 51 18, 54 14 Z" fill="#38BDF8" />
                {/* Front Leg (Green) */}
                <g style={{ transformOrigin: '42px 76px' }} className="animate-roblox-limb-b">
                  <rect x="33" y="74" width="17" height="38" rx="3" fill="#4B974B" stroke="#18181b" strokeWidth="2.5" />
                </g>
                {/* Front Arm (Yellow) */}
                <g style={{ transformOrigin: '42px 46px' }} className="animate-roblox-limb-a">
                  <rect x="34" y="42" width="16" height="36" rx="3" fill="#F5CD30" stroke="#18181b" strokeWidth="2.5" />
                </g>
              </svg>
            </div>

            {/* PLAYER 2 (Chasing / Right): Roblox Owner/Admin wielding Giant Ban Hammer */}
            <div className="relative flex flex-col items-center animate-roblox-bob">
              {/* Speed lines behind chaser */}
              <div className="absolute -right-12 top-8 flex flex-col gap-2 opacity-65">
                <span className="block w-10 h-0.5 bg-red-500 rounded-full" />
                <span className="block w-6 h-0.5 bg-purple-500 rounded-full translate-x-2" />
                <span className="block w-9 h-0.5 bg-red-400 rounded-full" />
              </div>

              <svg width="110" height="126" viewBox="0 0 110 126" className="overflow-visible drop-shadow-[0_0_20px_rgba(168,85,247,0.3)]">
                {/* Back Arm (Dark Crimson) */}
                <g style={{ transformOrigin: '56px 54px' }} className="animate-roblox-limb-a">
                  <rect x="48" y="50" width="16" height="36" rx="3" fill="#7F1D1D" stroke="#18181b" strokeWidth="2.5" />
                </g>
                {/* Back Leg */}
                <g style={{ transformOrigin: '56px 84px' }} className="animate-roblox-limb-b">
                  <rect x="48" y="82" width="17" height="38" rx="3" fill="#18181b" stroke="#09090b" strokeWidth="2.5" />
                </g>
                {/* Torso (Crimson Owner Jacket) */}
                <rect x="40" y="48" width="32" height="36" rx="4" fill="#DC2626" stroke="#18181b" strokeWidth="2.5" />
                <rect x="48" y="55" width="16" height="16" rx="3" fill="#9333EA" opacity="0.85" />
                {/* Head (Roblox Blocky Head) */}
                <rect x="39" y="18" width="34" height="30" rx="7" fill="#F5CD30" stroke="#18181b" strokeWidth="2.5" />
                {/* Owner Crown / Cap */}
                <path d="M37 21 L42 6 L51 15 L56 4 L61 15 L70 6 L75 21 Z" fill="#A855F7" stroke="#18181b" strokeWidth="2.2" />
                {/* Determined Angry Face looking LEFT */}
                <path d="M42 27 L50 30" stroke="#18181b" strokeWidth="2.5" strokeLinecap="round" />
                <path d="M53 30 L61 27" stroke="#18181b" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="46" cy="33" r="2.2" fill="#18181b" />
                <circle cx="56" cy="33" r="2.2" fill="#18181b" />
                <path d="M44 40 Q51 43 58 39" fill="none" stroke="#18181b" strokeWidth="2.2" strokeLinecap="round" />
                {/* Front Leg */}
                <g style={{ transformOrigin: '56px 84px' }} className="animate-roblox-limb-a">
                  <rect x="47" y="82" width="17" height="38" rx="3" fill="#27272A" stroke="#09090b" strokeWidth="2.5" />
                </g>
                {/* Front Arm holding Giant Roblox Ban Hammer swinging forward */}
                <g style={{ transformOrigin: '56px 54px' }} className="animate-roblox-hammer">
                  <rect x="48" y="50" width="16" height="34" rx="3" transform="rotate(-55 56 54)" fill="#EF4444" stroke="#18181b" strokeWidth="2.5" />
                  {/* Ban Hammer Handle */}
                  <rect x="10" y="34" width="44" height="7" rx="2.5" transform="rotate(-18 32 37)" fill="#78350F" stroke="#18181b" strokeWidth="2" />
                  {/* Giant Blocky Ban Hammer Head */}
                  <g transform="translate(-8, 12) rotate(-18 22 22)">
                    <rect x="0" y="6" width="32" height="44" rx="4" fill="#3F3F46" stroke="#18181b" strokeWidth="2.5" />
                    <rect x="0" y="6" width="32" height="9" rx="2" fill="#EF4444" stroke="#18181b" strokeWidth="2" />
                    <rect x="0" y="41" width="32" height="9" rx="2" fill="#A855F7" stroke="#18181b" strokeWidth="2" />
                    <text x="16" y="31" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="900" fontFamily="monospace">
                      BAN
                    </text>
                  </g>
                </g>
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Foreground Modal */}
      <div className="relative z-10 w-full max-w-lg rounded-2xl bg-zinc-950/90 border border-zinc-800 p-6 sm:p-8 shadow-2xl text-center">
        <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mx-auto mb-4 text-red-400">
          <Lock size={22} />
        </div>

        <p className="text-base sm:text-xl font-bold text-white leading-relaxed">
          Website was Deleted by an Official Owner/Co-Owner with the correct PIN{' '}
          <span className="font-mono font-black tracking-wider whitespace-nowrap">
            &gt;<span className="animate-red-to-purple">****</span>&lt;
          </span>
        </p>

        {mode === 'invited' && (
          <form onSubmit={handleSubmit} className="mt-6 space-y-3 text-left">
            <div className="relative flex items-center">
              <input
                type={showPinText ? 'text' : 'password'}
                autoComplete="off"
                value={pinAttempt}
                onChange={(e) => {
                  setPinAttempt(e.target.value);
                  if (pinError) setPinError(false);
                }}
                placeholder="Enter invite password / PIN..."
                className={`w-full bg-black border ${
                  pinError ? 'border-red-500' : 'border-zinc-700 focus:border-purple-500'
                } rounded-xl px-4 py-3 pr-11 text-sm font-mono text-white placeholder:text-zinc-500 outline-none transition-colors`}
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowPinText((v) => !v)}
                className="absolute right-3 text-zinc-400 hover:text-white p-1"
                title={showPinText ? 'Hide PIN' : 'Show PIN'}
              >
                {showPinText ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            {pinError && (
              <p className="text-xs font-bold text-red-400 text-center">
                Incorrect PIN / Password. Please ask an Owner for the invite PIN.
              </p>
            )}

            <button
              type="submit"
              disabled={!pinAttempt.trim()}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-red-600 to-purple-600 hover:from-red-500 hover:to-purple-500 text-white font-black text-xs uppercase tracking-widest transition-all disabled:opacity-40 cursor-pointer"
            >
              Unlock &amp; Enter Site
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

const UPDATE_LOG_STORAGE_KEY = 'galaxytok_update_log_hidden_date';

function getLocalUpdateDayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const SITE_UPDATE_HISTORY: { version: string; tag: string; highlights: string[] }[] = [
  {
    version: 'Update V3.2',
    tag: 'Latest',
    highlights: [
      'Added 13 new playable games: Gang Beasts, Generic Fighter Maybe, Get Yoked, Kindergarten 2, Kindergarten 3, PEAK, Papers, Please, Pixel Gun Survival, Plague Inc, SCP: Containment Breach, Scary Shawarma Kiosk: the ANOMALY, Sonic 3 Complete, and Speed Stars.',
      'Moved the New!! badge and yellow spotlight onto the latest 13 game additions.',
      'Added Teacher Bypass/Tools showcase, working Following & Friends feeds, and default Privacy Blur with always-on DM Blur.',
    ],
  },
  {
    version: 'Update V3.1',
    tag: 'Games & Log',
    highlights: [
      "Added 6 new playable games: Flappy Dunk, Flip Master, Minecraft: Story Mode, RE:RUN, Tattletail, and That's Not My Neighbor.",
      'Moved the New!! badge and yellow spotlight onto the latest game additions.',
      'Launched this animated Update Log modal with daily hide support.',
    ],
  },
  {
    version: 'Update V3.0',
    tag: 'GalaxyTok V3',
    highlights: [
      'Rebranded to GalaxyTok V3 with the cosmic infinity UI, intro animation, and bookmark banner.',
      'Moved Community Forums and #site-updates to Discord to keep Firebase fast, with read-quota protection and feed/story limits.',
      'Added Galaxy Movies Wi-Fi scanner (Auto-Find Working & Scan Wi-Fi), miniplayer hover controls, VixSrc movie referrer fix, TV/Anime server prioritization, and fixed Minecraft WASD input focus.',
    ],
  },
  {
    version: 'Update V2.0',
    tag: 'Live & Pro',
    highlights: [
      'Added real-time Voice & Video Calls, incoming call overlays, and Do Not Disturb (DND).',
      'Added Wiggy Physics (High Quality vs Low Quality modes), Dark/Light themes, and GalaxyPro profiles with custom banners and fonts.',
      'Upgraded Moderation Panel with transparent ban/unban reasons, appeals, report intercoms, and scheduled announcements.',
    ],
  },
  {
    version: 'Update V1.0',
    tag: 'Full Launch',
    highlights: [
      'Launched For You & Explore feeds, Mutual Friends privacy (Everyone, Friends Only, Only You), and DMs / Group Chats.',
      'Opened The Playground (Games & Apps) with Theater/Fullscreen mode, trailer hover previews, likes, and live play counts.',
      'Released Galaxy Movies with multi-server streaming, PiP miniplayer, and Galaxy Music with Listen Along sync.',
    ],
  },
  {
    version: 'Update V0.9 BETA',
    tag: 'Foundation',
    highlights: [
      'Added "Be Verified" flow with School ID verification and Holographic Badges across profiles and chat.',
      'Upgraded Upload Studio with Music Library, Animated Text layers (Float, Glitch, Pop), and 24-Hour Stories.',
      'Added Suggest Game/App and live camera recording improvements.',
    ],
  },
];

function SiteUpdateLogModal({
  isOpen,
  onContinue,
}: {
  isOpen: boolean;
  onContinue: (hideForToday: boolean) => void;
}) {
  const [hideForToday, setHideForToday] = useState(true);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="site-update-log-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[2600] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
        >
          <motion.div
            key="site-update-log-card"
            initial={{ opacity: 0, scale: 0.84, y: 28, filter: 'blur(8px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.9, y: 18, filter: 'blur(6px)' }}
            transition={{ type: 'spring', stiffness: 270, damping: 23 }}
            className="relative w-full max-w-xl rounded-3xl bg-[#0e0b1a] border border-purple-500/35 shadow-[0_24px_80px_rgba(139,92,246,0.35)] text-zinc-100 overflow-hidden flex flex-col max-h-[88vh]"
          >
            {/* Subtle Cosmic Header Glow */}
            <div className="pointer-events-none absolute -top-24 -right-24 w-60 h-60 rounded-full bg-fuchsia-600/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-24 w-60 h-60 rounded-full bg-cyan-500/15 blur-3xl" />

            {/* Modal Header */}
            <div className="relative z-10 px-6 pt-6 pb-4 border-b border-white/10 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-violet-600 via-fuchsia-500 to-cyan-400 flex items-center justify-center text-white shadow-lg shadow-purple-500/30 shrink-0">
                <Sparkles size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
                    GalaxyTok Update Log
                  </h2>
                  <span className="px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 font-black text-[10px] uppercase tracking-wider">
                    V3.1
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Every major update shipped from V0.9 BETA to today
                </p>
              </div>
            </div>

            {/* Scrollable Changelog Bullet List */}
            <div className="relative z-10 flex-1 overflow-y-auto px-6 py-4 space-y-3.5">
              {SITE_UPDATE_HISTORY.map((entry, idx) => (
                <motion.div
                  key={entry.version}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25, delay: 0.06 + idx * 0.05 }}
                  className={`rounded-2xl border p-4 ${
                    idx === 0
                      ? 'bg-gradient-to-br from-violet-500/15 via-fuchsia-500/10 to-cyan-500/10 border-amber-400/40'
                      : 'bg-white/[0.03] border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-sm font-extrabold text-white tracking-tight">
                      • {entry.version}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                        idx === 0
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-white/10 text-zinc-300'
                      }`}
                    >
                      {entry.tag}
                    </span>
                  </div>
                  <ul className="space-y-1.5 pl-4 text-xs text-zinc-300 leading-relaxed list-disc marker:text-fuchsia-400">
                    {entry.highlights.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </motion.div>
              ))}
            </div>

            {/* Bottom Small Title + Small Letter & Continue Button */}
            <div className="relative z-10 px-6 pb-5 pt-4 border-t border-white/10 bg-black/30 space-y-3.5">
              <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5">
                <p className="text-[11px] font-bold text-purple-300 tracking-wide">
                  A quick note from the GalaxyTok team
                </p>
                <p className="text-[11px] text-zinc-400 leading-relaxed mt-0.5">
                  Thanks for playing, watching, and hanging out on GalaxyTok V3! Since our forums moved to our Discord server to keep things fast, hop in anytime for #site-updates, bug reports, and new game or movie requests.
                </p>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={hideForToday}
                  onChange={(e) => setHideForToday(e.target.checked)}
                  className="w-4 h-4 rounded accent-fuchsia-500 cursor-pointer"
                />
                <span>Hide this update log for the entire day</span>
              </label>

              <button
                type="button"
                onClick={() => onContinue(hideForToday)}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-cyan-500 hover:brightness-110 text-white font-black text-xs uppercase tracking-widest shadow-lg shadow-purple-600/30 transition-all active:scale-[0.98] cursor-pointer"
              >
                Continue
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

type CommandEntry = {
  id: string;
  label: string;
  subtitle: string;
  section: 'Navigation' | 'Quick Actions' | 'Games' | 'Apps';
  icon?: string;
  run: () => void;
};

function CommandSearchModal({
  isOpen,
  onClose,
  currentUserHandle,
  theme,
  qualityMode,
  onToggleTheme,
  onOpenQualityModal,
  onTriggerBossKey,
  onTriggerTeacherLeak,
  onOpenSecurityShield,
}: {
  isOpen: boolean;
  onClose: () => void;
  currentUserHandle?: string;
  theme: 'light' | 'dark';
  qualityMode: 'low' | 'high' | null;
  onToggleTheme: () => void;
  onOpenQualityModal: () => void;
  onTriggerBossKey: () => void;
  onTriggerTeacherLeak: () => void;
  onOpenSecurityShield: () => void;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const entries: CommandEntry[] = React.useMemo(() => {
    const navEntries: CommandEntry[] = [
      { id: 'nav-home', label: 'For You Feed', subtitle: 'Watch trending short videos & life hacks', section: 'Navigation', run: () => navigate('/') },
      { id: 'nav-following', label: 'Following Feed', subtitle: 'Videos only from people you follow', section: 'Navigation', run: () => navigate('/?feed=following') },
      { id: 'nav-friends', label: 'Friends', subtitle: 'People you follow who follow you back', section: 'Navigation', run: () => navigate('/friends') },
      { id: 'nav-teacher-tools', label: 'Teacher Bypass/Tools (BETA)', subtitle: 'Boss Key, Auto Teacher Leak Shield, Shake Shield & Stealth Showcase', section: 'Navigation', run: () => navigate('/teacher-tools') },
      { id: 'nav-explore', label: 'Explore', subtitle: 'Discover creators and channels', section: 'Navigation', run: () => navigate('/explore') },
      { id: 'nav-games', label: 'Games (The Playground)', subtitle: 'Browse 70+ instant browser games', section: 'Navigation', run: () => navigate('/games-apps') },
      { id: 'nav-apps', label: 'Apps Hub', subtitle: 'Galaxy Music, Galaxy Movies, Roblox Studio, Blender & Snapchat', section: 'Navigation', run: () => navigate('/apps') },
      { id: 'nav-movies', label: 'Galaxy Movies', subtitle: 'Stream movies & TV shows', section: 'Navigation', run: () => navigate('/apps?play=cinema') },
      { id: 'nav-music', label: 'Galaxy Music', subtitle: 'Listen to tracks & playlists', section: 'Navigation', run: () => navigate('/apps?play=central-music') },
      { id: 'nav-messages', label: 'Messages & Group Chats', subtitle: 'Direct messages, voice & video calls', section: 'Navigation', run: () => navigate('/messages') },
      { id: 'nav-upload', label: 'Upload Studio', subtitle: 'Share a video or 24h story', section: 'Navigation', run: () => navigate('/upload') },
      ...(currentUserHandle
        ? [{ id: 'nav-profile', label: 'My Profile', subtitle: `@${currentUserHandle}`, section: 'Navigation' as const, run: () => navigate(`/profile/${currentUserHandle}`) }]
        : []),
    ];

    const actionEntries: CommandEntry[] = [
      { id: 'act-teacher-leak', label: 'Trigger Teacher Leak Shield', subtitle: 'Zoom Teacher Screen Leak alert, mute audio & open Classroom · Shift + ~', section: 'Quick Actions', run: onTriggerTeacherLeak },
      { id: 'act-security-shield', label: 'Open Teacher Shield & Security Settings', subtitle: 'Configure Auto Detector, Shake Shield, Tab Cloaker & Blur', section: 'Quick Actions', run: onOpenSecurityShield },
      { id: 'act-privacy-blur', label: 'Toggle Private Chat & Media Blur', subtitle: 'Lock/unlock blur on DMs, images & call previews · Alt + B', section: 'Quick Actions', run: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', altKey: true })) },
      { id: 'act-boss', label: 'Activate Boss Key (Classroom Cover)', subtitle: 'Instant Classroom screen & mute · Shortcut: ` or Tab', section: 'Quick Actions', run: onTriggerBossKey },
      { id: 'act-theme', label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`, subtitle: 'Update appearance immediately', section: 'Quick Actions', run: onToggleTheme },
      { id: 'act-quality', label: 'Quality Mode (Wiggy Physics)', subtitle: `Currently ${qualityMode === 'low' ? 'Low Quality' : 'High Quality'}`, section: 'Quick Actions', run: onOpenQualityModal },
    ];

    const appEntries: CommandEntry[] = APPS.map((item) => ({
      id: `play-${item.id}`,
      label: item.title,
      subtitle: `${item.category}${item.creator ? ` · ${item.creator}` : ''}`,
      section: 'Apps',
      icon: item.icon,
      run: () => navigate(`/apps?play=${encodeURIComponent(item.id)}`),
    }));

    const gameEntries: CommandEntry[] = GAMES.map((item) => ({
      id: `play-${item.id}`,
      label: item.title,
      subtitle: `${item.category}${item.creator ? ` · ${item.creator}` : ''}`,
      section: 'Games',
      icon: item.icon,
      run: () => navigate(`/games-apps?play=${encodeURIComponent(item.id)}`),
    }));

    const catalogEntries: CommandEntry[] = [...appEntries, ...gameEntries];

    const q = query.trim().toLowerCase();
    const all = [...navEntries, ...actionEntries, ...catalogEntries];
    if (!q) return all.slice(0, 18);
    return all
      .filter((entry) =>
        entry.label.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        entry.section.toLowerCase().includes(q)
      )
      .slice(0, 24);
  }, [query, currentUserHandle, theme, qualityMode, navigate, onToggleTheme, onOpenQualityModal, onTriggerBossKey, onTriggerTeacherLeak, onOpenSecurityShield]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const executeEntry = (entry: CommandEntry) => {
    onClose();
    entry.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (entries.length ? (prev + 1) % entries.length : 0));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (entries.length ? (prev - 1 + entries.length) % entries.length : 0));
      return;
    }
    if (e.key === 'Enter' && entries[selectedIndex]) {
      e.preventDefault();
      executeEntry(entries[selectedIndex]);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="command-search-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[2750] flex items-start justify-center pt-[10vh] px-4 bg-black/70 backdrop-blur-md"
        >
          <motion.div
            key="command-search-dialog"
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="w-full max-w-xl rounded-2xl bg-[#111116] border border-white/15 shadow-[0_28px_80px_rgba(0,0,0,0.75)] text-zinc-100 overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/10">
              <Search size={18} className="text-zinc-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to a game, movie, page, or quick action..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 outline-none select-text cursor-text"
              />
              <button
                type="button"
                onClick={onClose}
                className="px-2 py-1 rounded-md bg-white/[0.06] hover:bg-white/10 text-[10px] font-mono text-zinc-400 cursor-pointer"
              >
                ESC
              </button>
            </div>

            <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
              {entries.length === 0 ? (
                <div className="py-12 text-center text-xs text-zinc-500">
                  No matching games, pages, or actions found for &ldquo;{query}&rdquo;.
                </div>
              ) : (
                entries.map((entry, idx) => {
                  const isSelected = idx === selectedIndex;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => executeEntry(entry)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-white/10 text-white'
                          : 'text-zinc-300 hover:bg-white/[0.05]'
                      }`}
                    >
                      {entry.icon ? (
                        <img
                          src={entry.icon}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover bg-zinc-800 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-300 shrink-0">
                          {entry.section === 'Quick Actions' ? <Zap size={16} /> : <Compass size={16} />}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold truncate">{entry.label}</span>
                          <span className="text-[10px] text-zinc-500 shrink-0">{entry.section}</span>
                        </div>
                        <p className="text-xs text-zinc-400 truncate">{entry.subtitle}</p>
                      </div>
                      {isSelected && (
                        <CornerDownLeft size={14} className="text-zinc-400 shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-white/10 bg-black/30 flex items-center justify-between text-[11px] text-zinc-500">
              <span>Use ↑ ↓ to navigate · Enter to open</span>
              <span className="font-mono">/ or Ctrl+K</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

type ClassroomCourse = {
  id: string;
  name: string;
  section: string;
  teacher: string;
  initial: string;
  avatarBg: string;
  bannerBg: string;
  darkText?: boolean;
  motif: 'tickets' | 'magnet' | 'notebook' | 'campus' | 'book' | 'monument' | 'ruler' | 'laptop' | 'leaf' | 'easel';
  dueLabel?: string;
  assignment?: string;
};

const CLASSROOM_MOCK_COURSES: ClassroomCourse[] = [
  {
    id: 'robotics-club',
    name: 'Robotics & Coding Club',
    section: '',
    teacher: 'Ms. Elena Brooks',
    initial: 'R',
    avatarBg: '#1e88e5',
    bannerBg: 'from-[#a6d4ff] to-[#7dc0ff]',
    darkText: true,
    motif: 'tickets',
  },
  {
    id: 'algebra-1',
    name: 'Algebra 1 Periods 1, 2',
    section: 'Fall 2026',
    teacher: 'Mr. David Alvarez',
    initial: 'A',
    avatarBg: '#1565c0',
    bannerBg: 'from-[#356ad6] to-[#1e4bb8]',
    motif: 'magnet',
  },
  {
    id: 'pre-ap-english',
    name: 'Pre-AP English 1',
    section: '3',
    teacher: 'Mrs. Claire Bennett',
    initial: 'P',
    avatarBg: '#c2185b',
    bannerBg: 'from-[#7d55b3] to-[#5e3898]',
    motif: 'notebook',
  },
  {
    id: 'freshmen-2030',
    name: 'Freshmen - Class of 2030',
    section: '',
    teacher: 'Ms. Hannah Park',
    initial: 'F',
    avatarBg: '#8d6e63',
    bannerBg: 'from-[#b5cbe2] to-[#9ab3ce]',
    darkText: true,
    motif: 'campus',
  },
  {
    id: 'freshman-advisory',
    name: 'Freshman Advisory 4B',
    section: '4B',
    teacher: 'Ms. Rachel Kim',
    initial: 'M',
    avatarBg: '#6d7d8b',
    bannerBg: 'from-[#db5f3a] to-[#bf4521]',
    motif: 'book',
  },
  {
    id: 'world-history',
    name: '5th Hour Pre-AP World History',
    section: '',
    teacher: 'Mrs. Sofia Patel',
    initial: '5',
    avatarBg: '#bf7a4b',
    bannerBg: 'from-[#e5c9b0] to-[#d4ae8c]',
    darkText: true,
    motif: 'monument',
    dueLabel: 'Due Friday',
    assignment: '11:59 PM – Friday: Final Exam Review',
  },
  {
    id: 'pe-1',
    name: '6th Period PE 1',
    section: '6A, 6B',
    teacher: 'Coach Marcus Grant',
    initial: '6',
    avatarBg: '#5d4037',
    bannerBg: 'from-[#0277bd] to-[#01579b]',
    motif: 'ruler',
  },
  {
    id: 'ap-csp',
    name: 'AP Computer Science Principles',
    section: 'Period 7',
    teacher: 'Ms. Tessa Nguyen',
    initial: 'A',
    avatarBg: '#00838f',
    bannerBg: 'from-[#0097a7] to-[#006978]',
    motif: 'laptop',
    dueLabel: 'Due Tuesday',
    assignment: 'Lesson 5: Conditionals Explore',
  },
  {
    id: 'preap-bio',
    name: 'PreAP Bio 8th',
    section: '8',
    teacher: 'Dr. Priya Nair',
    initial: 'P',
    avatarBg: '#7b1fa2',
    bannerBg: 'from-[#00796b] to-[#004d40]',
    motif: 'leaf',
  },
  {
    id: 'art-media-club',
    name: 'Art & Media Club',
    section: 'Room 204',
    teacher: 'Mr. Leo Torres',
    initial: 'A',
    avatarBg: '#d32f2f',
    bannerBg: 'from-[#c62828] to-[#961717]',
    motif: 'easel',
  },
];

function TeacherLeakOverlay({ isOpen }: { isOpen: boolean }) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="teacher-leak-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/80 overflow-hidden select-none"
          role="alertdialog"
          aria-modal="true"
          aria-label="Teacher Screen Leak"
        >
          <motion.div
            key="teacher-leak-box"
            initial={{ scale: 0.18, borderRadius: 24, opacity: 0.92 }}
            animate={{ scale: 1, borderRadius: 0, opacity: 1 }}
            transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
            className="w-screen h-screen bg-black flex flex-col items-center justify-center p-6 text-center relative"
          >
            <motion.p
              initial={{ opacity: 1, scale: 1 }}
              animate={{ opacity: 0, scale: 1.15 }}
              transition={{ duration: 0.32, delay: 0.08 }}
              className="absolute text-white/85 text-sm font-bold tracking-widest uppercase pointer-events-none"
            >
              Teacher Leak
            </motion.p>
            <motion.div
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.32, delay: 0.24 }}
              className="flex flex-col items-center"
            >
              <h1 className="text-red-500 font-black text-4xl sm:text-6xl tracking-tight leading-none">
                Teacher Screen Leak
              </h1>
              <p className="text-zinc-400 text-xs sm:text-sm font-medium mt-3">
                Taking you to an Educational Site Quickly!!
              </p>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const TAB_CLOAK_PRESETS: Record<
  'default' | 'classroom' | 'docs' | 'drive' | 'canvas' | 'khan',
  { label: string; title: string; icon: string }
> = {
  default: {
    label: 'Default',
    title: 'Home- Classroom',
    icon: './favicon.svg',
  },
  classroom: {
    label: 'Classroom',
    title: 'Home - Classroom',
    icon: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#0f9d58"/><rect x="3" y="3" width="26" height="26" rx="4" fill="none" stroke="#f4b400" stroke-width="2.5"/><text x="16" y="21" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="bold" fill="#fff">C</text></svg>'),
  },
  docs: {
    label: 'Google Docs',
    title: 'Untitled document - Google Docs',
    icon: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="5" y="2" width="22" height="28" rx="3" fill="#4285f4"/><rect x="9" y="10" width="14" height="2.2" rx="1" fill="#fff"/><rect x="9" y="15" width="14" height="2.2" rx="1" fill="#fff"/><rect x="9" y="20" width="9" height="2.2" rx="1" fill="#fff"/></svg>'),
  },
  drive: {
    label: 'Google Drive',
    title: 'My Drive - Google Drive',
    icon: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><polygon points="11,4 21,4 29,18 19,18" fill="#fbbc04"/><polygon points="3,18 11,4 16,13 8,27" fill="#0f9d58"/><polygon points="8,27 24,27 29,18 13,18" fill="#4285f4"/></svg>'),
  },
  canvas: {
    label: 'Canvas',
    title: 'Dashboard - Canvas',
    icon: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#e13f2b"/><circle cx="16" cy="16" r="5" fill="#fff"/><circle cx="16" cy="6" r="2.2" fill="#fff"/><circle cx="16" cy="26" r="2.2" fill="#fff"/><circle cx="6" cy="16" r="2.2" fill="#fff"/><circle cx="26" cy="16" r="2.2" fill="#fff"/></svg>'),
  },
  khan: {
    label: 'Khan Academy',
    title: 'Dashboard | Khan Academy',
    icon: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><polygon points="16,2 28,9 28,23 16,30 4,23 4,9" fill="#14bf96"/><circle cx="16" cy="12" r="3" fill="#fff"/><path d="M10 17c2.5 0 4.8 1.5 6 4 1.2-2.5 3.5-4 6-4 0 5-2.8 8-6 8s-6-3-6-8z" fill="#fff"/></svg>'),
  },
};

function SecurityShieldModal({
  isOpen,
  onClose,
  detectorEnabled,
  onToggleDetector,
  extensionGuard,
  onToggleExtensionGuard,
  focusGuard,
  onToggleFocusGuard,
  cameraGuard,
  onToggleCameraGuard,
  cameraError,
  onTestTeacherLeak,
  shakeShieldEnabled,
  onToggleShakeShield,
  shakePermissionStatus,
  onRequestShakePermission,
  privacyBlurAutoOnLeave,
  onTogglePrivacyBlurAuto,
  privacyBlurLocked,
  onTogglePrivacyBlurLocked,
  tabCloakPreset,
  onChangeTabCloakPreset,
  tabAutoCloakOnLeave,
  onToggleTabAutoCloak,
}: {
  isOpen: boolean;
  onClose: () => void;
  detectorEnabled: boolean;
  onToggleDetector: (val: boolean) => void;
  extensionGuard: boolean;
  onToggleExtensionGuard: (val: boolean) => void;
  focusGuard: boolean;
  onToggleFocusGuard: (val: boolean) => void;
  cameraGuard: boolean;
  onToggleCameraGuard: (val: boolean) => void;
  cameraError: string | null;
  onTestTeacherLeak: () => void;
  shakeShieldEnabled: boolean;
  onToggleShakeShield: (val: boolean) => void;
  shakePermissionStatus: 'ready' | 'needs_prompt' | 'denied';
  onRequestShakePermission: () => void;
  privacyBlurAutoOnLeave: boolean;
  onTogglePrivacyBlurAuto: (val: boolean) => void;
  privacyBlurLocked: boolean;
  onTogglePrivacyBlurLocked: () => void;
  tabCloakPreset: 'default' | 'classroom' | 'docs' | 'drive' | 'canvas' | 'khan';
  onChangeTabCloakPreset: (preset: 'default' | 'classroom' | 'docs' | 'drive' | 'canvas' | 'khan') => void;
  tabAutoCloakOnLeave: boolean;
  onToggleTabAutoCloak: (val: boolean) => void;
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="security-shield-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[2800] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
        >
          <motion.div
            key="security-shield-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl bg-[#111116] border border-white/15 shadow-[0_28px_80px_rgba(0,0,0,0.8)] text-zinc-100 overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Shield size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-black tracking-tight text-white">Teacher Shield &amp; Security</h2>
                  <p className="text-[11px] text-zinc-400">Leak Shield: Shift + ~ · Privacy Blur: Alt + B</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs overflow-y-auto">
              <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white/[0.04] border border-white/10 cursor-pointer">
                <div>
                  <p className="font-bold text-white">Auto Teacher Leak Detector</p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">Runs in the background to trigger screen shield + Classroom cover</p>
                </div>
                <input
                  type="checkbox"
                  checked={detectorEnabled}
                  onChange={(e) => onToggleDetector(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 cursor-pointer shrink-0"
                />
              </label>

              <div className={`space-y-2 transition-opacity ${detectorEnabled ? 'opacity-100' : 'opacity-45 pointer-events-none'}`}>
                <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer">
                  <div>
                    <p className="font-semibold text-zinc-200">Monitor Overlay &amp; Extension Guard</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">Watches for unexpected injected screen-lock or monitoring overlays</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={extensionGuard}
                    onChange={(e) => onToggleExtensionGuard(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500 cursor-pointer shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer">
                  <div>
                    <p className="font-semibold text-zinc-200">Focus-Steal &amp; Viewport Lock Guard</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">Detects abrupt external window shrink paired with sudden focus loss</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={focusGuard}
                    onChange={(e) => onToggleFocusGuard(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500 cursor-pointer shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer">
                  <div className="min-w-0">
                    <p className="font-semibold text-zinc-200 flex items-center gap-1.5">
                      <Camera size={13} className="text-sky-400 shrink-0" />
                      <span>Camera Approach Motion Guard (Opt-in)</span>
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">Local-only motion check using your webcam; nothing is recorded or sent</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={cameraGuard}
                    onChange={(e) => onToggleCameraGuard(e.target.checked)}
                    className="w-4 h-4 accent-sky-500 cursor-pointer shrink-0"
                  />
                </label>
                {cameraError && (
                  <p className="text-[11px] text-amber-400 px-1">{cameraError}</p>
                )}
              </div>

              {/* Shake Device Shield (Mobile) */}
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="font-bold text-white">Shake Device to Trigger Shield</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">Shake your phone or tablet firmly to instantly trigger Teacher Leak + Classroom</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={shakeShieldEnabled}
                    onChange={(e) => onToggleShakeShield(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500 cursor-pointer shrink-0"
                  />
                </label>
                {shakePermissionStatus === 'needs_prompt' && (
                  <button
                    type="button"
                    onClick={onRequestShakePermission}
                    className="w-full py-2 px-3 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-sky-300 font-bold text-[11px] transition-colors cursor-pointer"
                  >
                    Allow Motion Sensor for Shake Shield
                  </button>
                )}
                {shakePermissionStatus === 'denied' && (
                  <p className="text-[11px] text-amber-400">Motion sensor access was blocked by browser settings.</p>
                )}
              </div>

              {/* Cursor-Off Blur System + Private DM Blur */}
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-white flex items-center gap-1.5">
                      <EyeOff size={13} className="text-purple-400" />
                      <span>Cursor-Off Blur System</span>
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">Active by default: blurs the page whenever your cursor leaves the site. Turning it off disables cursor-off blur while DM Blur stays ON.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTogglePrivacyBlurAuto(!privacyBlurAutoOnLeave)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
                      privacyBlurAutoOnLeave
                        ? 'bg-purple-600 text-white'
                        : 'bg-white/10 hover:bg-white/15 text-zinc-200'
                    }`}
                  >
                    {privacyBlurAutoOnLeave ? 'On (Default)' : 'Off · DM Safe'}
                  </button>
                </div>
                <label className="flex items-center justify-between gap-3 pt-2 border-t border-white/10 cursor-pointer">
                  <span className="text-[11px] text-zinc-300 font-medium">Instant Media Lock (Alt + B) — lock-blur media even while cursor is on site</span>
                  <input
                    type="checkbox"
                    checked={privacyBlurLocked}
                    onChange={() => onTogglePrivacyBlurLocked()}
                    className="w-4 h-4 accent-purple-500 cursor-pointer shrink-0"
                  />
                </label>
              </div>

              {/* Tab Title & Icon Stealth Cloaker */}
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5">
                <div>
                  <p className="font-bold text-white">Tab Title &amp; Icon Stealth Cloaker</p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">Disguise your browser tab title and favicon anytime</p>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['default', 'classroom', 'docs', 'drive', 'canvas', 'khan'] as const).map((key) => {
                    const active = tabCloakPreset === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onChangeTabCloakPreset(key)}
                        className={`px-2 py-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer truncate ${
                          active
                            ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                            : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/10'
                        }`}
                      >
                        {TAB_CLOAK_PRESETS[key].label}
                      </button>
                    );
                  })}
                </div>
                <label className="flex items-center justify-between gap-3 pt-1 border-t border-white/10 cursor-pointer">
                  <span className="text-[11px] text-zinc-300 font-medium">Auto-cloak to Google Docs when switching to another tab</span>
                  <input
                    type="checkbox"
                    checked={tabAutoCloakOnLeave}
                    onChange={(e) => onToggleTabAutoCloak(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500 cursor-pointer shrink-0"
                  />
                </label>
              </div>

              <div className="pt-1 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onTestTeacherLeak}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs transition-colors cursor-pointer"
                >
                  Trigger / Test Teacher Leak
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 font-semibold text-xs transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ClassroomBannerArtwork({ motif }: { motif: ClassroomCourse['motif'] }) {
  switch (motif) {
    case 'tickets':
      return (
        <svg className="absolute right-0 top-0 h-full w-44 pointer-events-none opacity-85" viewBox="0 0 180 100" fill="none">
          <rect x="65" y="14" width="38" height="62" rx="6" transform="rotate(-14 65 14)" fill="#f9ab00" opacity="0.85" />
          <rect x="108" y="8" width="44" height="68" rx="6" transform="rotate(10 108 8)" fill="#ea4335" opacity="0.82" />
          <circle cx="52" cy="24" r="10" fill="#ffffff" opacity="0.45" />
          <circle cx="150" cy="76" r="16" fill="#4285f4" opacity="0.35" />
          <path d="M22 80 L48 56 L74 80 Z" fill="#ffffff" opacity="0.35" />
        </svg>
      );
    case 'magnet':
      return (
        <svg className="absolute right-0 top-0 h-full w-44 pointer-events-none opacity-85" viewBox="0 0 180 100" fill="none">
          <path d="M112 16 A24 24 0 1 1 82 52" stroke="#ffffff" strokeWidth="14" strokeLinecap="round" opacity="0.25" />
          <path d="M126 12 A22 22 0 1 1 94 48" stroke="#fbbc04" strokeWidth="10" strokeLinecap="round" opacity="0.85" />
          <rect x="52" y="20" width="24" height="10" rx="5" transform="rotate(-25 52 20)" fill="#ffffff" opacity="0.65" />
          <rect x="136" y="54" width="26" height="10" rx="5" transform="rotate(20 136 54)" fill="#ffffff" opacity="0.55" />
        </svg>
      );
    case 'notebook':
      return (
        <svg className="absolute right-0 top-0 h-full w-44 pointer-events-none opacity-90" viewBox="0 0 180 100" fill="none">
          <rect x="92" y="6" width="54" height="76" rx="6" transform="rotate(16 92 6)" fill="#f3e5f5" opacity="0.9" />
          <line x1="102" y1="24" x2="136" y2="34" stroke="#9c27b0" strokeWidth="2" opacity="0.5" />
          <line x1="98" y1="36" x2="132" y2="46" stroke="#9c27b0" strokeWidth="2" opacity="0.5" />
          <line x1="94" y1="48" x2="128" y2="58" stroke="#9c27b0" strokeWidth="2" opacity="0.5" />
          <rect x="54" y="38" width="12" height="50" rx="4" transform="rotate(-35 54 38)" fill="#ffca28" opacity="0.85" />
        </svg>
      );
    case 'campus':
      return (
        <svg className="absolute right-0 top-0 h-full w-48 pointer-events-none opacity-45" viewBox="0 0 200 100" fill="none">
          <rect x="24" y="42" width="152" height="58" rx="4" fill="#ffffff" />
          <rect x="40" y="22" width="120" height="30" rx="14" fill="#e8f0fe" />
          <rect x="52" y="54" width="14" height="28" fill="#9bb3ce" />
          <rect x="78" y="54" width="14" height="28" fill="#9bb3ce" />
          <rect x="104" y="54" width="14" height="28" fill="#9bb3ce" />
          <rect x="130" y="54" width="14" height="28" fill="#9bb3ce" />
        </svg>
      );
    case 'book':
      return (
        <svg className="absolute right-0 top-0 h-full w-44 pointer-events-none opacity-90" viewBox="0 0 180 100" fill="none">
          <rect x="96" y="10" width="56" height="68" rx="6" transform="rotate(-12 96 10)" fill="#ff7043" />
          <rect x="104" y="14" width="44" height="58" rx="4" transform="rotate(-12 104 14)" fill="#ffab91" opacity="0.65" />
          <rect x="66" y="42" width="10" height="46" rx="3" transform="rotate(35 66 42)" fill="#42a5f5" />
        </svg>
      );
    case 'monument':
      return (
        <svg className="absolute right-0 top-0 h-full w-48 pointer-events-none opacity-55" viewBox="0 0 200 100" fill="none">
          <path d="M56 96 L56 54 Q72 28 88 54 L88 96 Z" fill="#c66942" />
          <path d="M92 96 L92 40 Q112 10 132 40 L132 96 Z" fill="#d97b50" />
          <path d="M136 96 L136 58 Q150 36 164 58 L164 96 Z" fill="#b85b35" />
          <circle cx="112" cy="18" r="7" fill="#f9ab00" />
        </svg>
      );
    case 'ruler':
      return (
        <svg className="absolute right-0 top-0 h-full w-44 pointer-events-none opacity-85" viewBox="0 0 180 100" fill="none">
          <rect x="74" y="16" width="14" height="58" rx="3" transform="rotate(-38 74 16)" fill="#90caf9" />
          <rect x="114" y="10" width="22" height="72" rx="4" transform="rotate(24 114 10)" fill="#4fc3f7" />
          <circle cx="152" cy="26" r="10" fill="#ffffff" opacity="0.25" />
        </svg>
      );
    case 'laptop':
      return (
        <svg className="absolute right-0 top-0 h-full w-44 pointer-events-none opacity-90" viewBox="0 0 180 100" fill="none">
          <rect x="84" y="14" width="66" height="44" rx="5" transform="rotate(-8 84 14)" fill="#e0f7fa" opacity="0.9" />
          <rect x="92" y="21" width="50" height="30" rx="2" transform="rotate(-8 92 21)" fill="#006064" opacity="0.7" />
          <rect x="76" y="62" width="76" height="8" rx="3" transform="rotate(-8 76 62)" fill="#80deea" />
        </svg>
      );
    case 'leaf':
      return (
        <svg className="absolute right-0 top-0 h-full w-44 pointer-events-none opacity-85" viewBox="0 0 180 100" fill="none">
          <path d="M110 86 Q116 32 162 18 Q154 64 110 86 Z" fill="#80cbc4" opacity="0.7" />
          <path d="M84 82 Q76 42 114 26 Q118 62 84 82 Z" fill="#a5d6a7" opacity="0.65" />
        </svg>
      );
    case 'easel':
    default:
      return (
        <svg className="absolute right-0 top-0 h-full w-44 pointer-events-none opacity-80" viewBox="0 0 180 100" fill="none">
          <circle cx="122" cy="40" r="24" fill="#ffcdd2" opacity="0.4" />
          <rect x="132" y="18" width="28" height="44" rx="6" transform="rotate(14 132 18)" fill="#ffab91" opacity="0.7" />
          <circle cx="84" cy="28" r="10" fill="#ffffff" opacity="0.3" />
        </svg>
      );
  }
}

function BossKeyClassroomCover({
  isOpen,
  panicKeyMode,
  teacherLeakReason,
  onDismiss,
}: {
  isOpen: boolean;
  panicKeyMode: 'both' | 'backquote' | 'tab';
  teacherLeakReason?: string | null;
  onDismiss: () => void;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [enrolledExpanded, setEnrolledExpanded] = useState(true);
  const [activeNav, setActiveNav] = useState<'home' | 'calendar' | 'todo' | 'archived' | string>('home');

  if (!isOpen) return null;

  const shortcutText =
    panicKeyMode === 'both' ? '` or Tab' : panicKeyMode === 'backquote' ? '`' : 'Tab';

  const selectedCourse = CLASSROOM_MOCK_COURSES.find((c) => c.id === activeNav);

  return (
    <div
      className="fixed inset-0 z-[99999] bg-white text-[#3c4043] overflow-hidden select-none flex flex-col font-sans"
      role="dialog"
      aria-label="Home - Classroom"
    >
      {/* Modern Google Classroom Top Bar */}
      <header className="h-16 px-3 sm:px-5 border-b border-[#e0e0e0] bg-white flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className="w-11 h-11 rounded-full hover:bg-[#f1f3f4] text-[#5f6368] flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Main menu"
            title="Toggle sidebar"
          >
            <Menu size={22} />
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('home')}
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <svg width="28" height="24" viewBox="0 0 28 24" fill="none" aria-hidden="true">
              <rect x="1" y="1" width="26" height="22" rx="3" fill="#0f9d58" stroke="#fbbc04" strokeWidth="2" />
              <circle cx="14" cy="9.5" r="2.2" fill="#ffffff" />
              <path d="M9.5 16.5C9.5 14 11.5 12.8 14 12.8C16.5 12.8 18.5 14 18.5 16.5" fill="#ffffff" />
              <rect x="17" y="18.2" width="5.5" height="1.8" rx="0.9" fill="#ffffff" />
            </svg>
            <span className="text-[21px] font-normal text-[#5f6368] group-hover:text-[#1e8e3e] transition-colors tracking-tight">
              Classroom
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          <a
            href="https://classroom.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full hover:bg-[#f1f3f4] text-[#5f6368] text-xs font-medium transition-colors"
            title="Open real Google Classroom in a new tab"
          >
            <ExternalLink size={13} />
          </a>
          <button
            type="button"
            onClick={() => setActiveNav('home')}
            className="w-10 h-10 rounded-full hover:bg-[#f1f3f4] text-[#5f6368] flex items-center justify-center cursor-pointer"
            title="Create or join a class"
          >
            <Plus size={20} />
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('home')}
            className="w-10 h-10 rounded-full hover:bg-[#f1f3f4] text-[#5f6368] flex items-center justify-center cursor-pointer"
            title="Google apps"
          >
            <LayoutGrid size={19} />
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="w-8 h-8 ml-1 rounded-full bg-[#1967d2] text-white text-xs font-semibold flex items-center justify-center cursor-pointer hover:ring-4 hover:ring-[#e8f0fe] transition-all"
            title={`Account · Click or press ${shortcutText} to return`}
          >
            S
          </button>
        </div>
      </header>

      {/* Main Two-Column Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden bg-white">
        {/* Left Navigation Drawer */}
        {sidebarOpen && (
          <aside className="hidden md:flex flex-col w-[264px] shrink-0 bg-white border-r border-[#e0e0e0] py-2.5 overflow-y-auto">
            <nav className="space-y-0.5 pr-3">
              <button
                type="button"
                onClick={() => setActiveNav('home')}
                className={`w-full flex items-center gap-4 pl-6 pr-4 py-2.5 rounded-r-full text-[14px] font-medium transition-colors cursor-pointer ${
                  activeNav === 'home'
                    ? 'bg-[#c2e7ff] text-[#001d35]'
                    : 'text-[#3c4043] hover:bg-[#f1f3f4]'
                }`}
              >
                <Home size={19} className={activeNav === 'home' ? 'text-[#001d35]' : 'text-[#5f6368]'} />
                <span>Home</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveNav('calendar')}
                className={`w-full flex items-center gap-4 pl-6 pr-4 py-2.5 rounded-r-full text-[14px] font-medium transition-colors cursor-pointer ${
                  activeNav === 'calendar'
                    ? 'bg-[#e8eaed] text-[#202124]'
                    : 'text-[#3c4043] hover:bg-[#f1f3f4]'
                }`}
              >
                <Calendar size={19} className="text-[#5f6368]" />
                <span>Calendar</span>
              </button>
            </nav>

            <div className="my-2.5 border-t border-[#e0e0e0]" />

            {/* Enrolled Section */}
            <div className="pr-3">
              <button
                type="button"
                onClick={() => setEnrolledExpanded((prev) => !prev)}
                className="w-full flex items-center justify-between pl-6 pr-4 py-2.5 rounded-r-full text-[14px] font-medium text-[#3c4043] hover:bg-[#f1f3f4] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-4">
                  <GraduationCap size={19} className="text-[#5f6368]" />
                  <span>Enrolled</span>
                </span>
                {enrolledExpanded ? (
                  <ChevronUp size={16} className="text-[#5f6368]" />
                ) : (
                  <ChevronDown size={16} className="text-[#5f6368]" />
                )}
              </button>

              {enrolledExpanded && (
                <div className="mt-0.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveNav('todo')}
                    className={`w-full flex items-center gap-4 pl-6 pr-4 py-2 rounded-r-full text-[14px] font-medium transition-colors cursor-pointer ${
                      activeNav === 'todo'
                        ? 'bg-[#c2e7ff] text-[#001d35]'
                        : 'text-[#3c4043] hover:bg-[#f1f3f4]'
                    }`}
                  >
                    <ClipboardCheck size={18} className="text-[#5f6368] shrink-0" />
                    <span>To-do</span>
                  </button>

                  {CLASSROOM_MOCK_COURSES.map((course) => {
                    const active = activeNav === course.id;
                    return (
                      <button
                        key={course.id}
                        type="button"
                        onClick={() => setActiveNav(course.id)}
                        className={`w-full flex items-center gap-3.5 pl-5 pr-4 py-2 rounded-r-full text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#c2e7ff] text-[#001d35]'
                            : 'text-[#3c4043] hover:bg-[#f1f3f4]'
                        }`}
                      >
                        <span
                          className="w-7 h-7 rounded-full text-white text-[13px] font-medium flex items-center justify-center shrink-0"
                          style={{ backgroundColor: course.avatarBg }}
                        >
                          {course.initial}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-medium truncate leading-tight">
                            {course.name}
                          </span>
                          {course.section && (
                            <span className="block text-[11px] text-[#5f6368] truncate leading-tight mt-0.5">
                              {course.section}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="my-2.5 border-t border-[#e0e0e0]" />

            <div className="space-y-0.5 pr-3">
              <button
                type="button"
                onClick={() => setActiveNav('archived')}
                className={`w-full flex items-center gap-4 pl-6 pr-4 py-2.5 rounded-r-full text-[14px] font-medium transition-colors cursor-pointer ${
                  activeNav === 'archived'
                    ? 'bg-[#e8eaed] text-[#202124]'
                    : 'text-[#3c4043] hover:bg-[#f1f3f4]'
                }`}
              >
                <Archive size={18} className="text-[#5f6368]" />
                <span>Archived classes</span>
              </button>
              <button
                type="button"
                onClick={onDismiss}
                className="w-full flex items-center gap-4 pl-6 pr-4 py-2.5 rounded-r-full text-[14px] font-medium text-[#3c4043] hover:bg-[#f1f3f4] transition-colors cursor-pointer"
                title="Settings"
              >
                <Settings size={18} className="text-[#5f6368]" />
                <span>Settings</span>
              </button>
            </div>
          </aside>
        )}

        {/* Main Classroom Viewport */}
        <main className="flex-1 overflow-y-auto px-5 sm:px-8 py-5 pb-24 relative bg-white">
          {selectedCourse ? (
            <div className="max-w-4xl mx-auto space-y-5">
              <button
                type="button"
                onClick={() => setActiveNav('home')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1a73e8] hover:underline cursor-pointer"
              >
                <ArrowLeft size={15} />
                <span>Back to Classes</span>
              </button>
              <div className={`relative h-48 rounded-xl bg-gradient-to-br ${selectedCourse.bannerBg} p-6 flex flex-col justify-end overflow-hidden ${selectedCourse.darkText ? 'text-[#202124]' : 'text-white'}`}>
                <ClassroomBannerArtwork motif={selectedCourse.motif} />
                <h2 className="text-2xl sm:text-3xl font-normal relative z-10">{selectedCourse.name}</h2>
                <p className="text-sm opacity-90 relative z-10 mt-1">
                  {selectedCourse.section ? `${selectedCourse.section} · ` : ''}{selectedCourse.teacher}
                </p>
              </div>
              <div className="rounded-xl border border-[#dadce0] p-5 bg-white space-y-3">
                <h3 className="text-sm font-medium text-[#202124]">Upcoming</h3>
                {selectedCourse.assignment ? (
                  <div className="p-3 rounded-lg bg-[#f8f9fa] border border-[#e0e0e0]">
                    <p className="text-xs font-medium text-[#5f6368]">{selectedCourse.dueLabel}</p>
                    <p className="text-sm font-medium text-[#202124] mt-0.5">{selectedCourse.assignment}</p>
                  </div>
                ) : (
                  <p className="text-sm text-[#5f6368]">Woohoo, no work due soon!</p>
                )}
              </div>
            </div>
          ) : activeNav === 'calendar' ? (
            <div className="max-w-4xl mx-auto space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[22px] font-normal text-[#202124]">Calendar · This Week</h2>
                <button
                  type="button"
                  onClick={() => setActiveNav('home')}
                  className="text-sm font-medium text-[#1a73e8] hover:underline cursor-pointer"
                >
                  Classes
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {CLASSROOM_MOCK_COURSES.filter((c) => c.assignment).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveNav(c.id)}
                    className="text-left rounded-lg border border-[#dadce0] p-4 hover:shadow-sm transition-shadow cursor-pointer"
                  >
                    <p className="text-xs font-medium text-[#1a73e8]">{c.dueLabel}</p>
                    <p className="text-sm font-medium text-[#202124] mt-1">{c.assignment}</p>
                    <p className="text-xs text-[#5f6368] mt-1">{c.name}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : activeNav === 'todo' ? (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="flex items-center justify-between border-b border-[#e0e0e0] pb-3">
                <h2 className="text-[22px] font-normal text-[#202124]">To-do · Assigned</h2>
                <button
                  type="button"
                  onClick={() => setActiveNav('home')}
                  className="text-sm font-medium text-[#1a73e8] hover:underline cursor-pointer"
                >
                  All classes
                </button>
              </div>
              <div className="space-y-2.5">
                {CLASSROOM_MOCK_COURSES.filter((c) => c.assignment).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveNav(c.id)}
                    className="w-full text-left flex items-center justify-between p-4 rounded-lg border border-[#dadce0] hover:bg-[#f8f9fa] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-8 h-8 rounded-full text-white text-xs font-medium flex items-center justify-center shrink-0"
                        style={{ backgroundColor: c.avatarBg }}
                      >
                        {c.initial}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#202124] truncate">{c.assignment}</p>
                        <p className="text-xs text-[#5f6368] truncate">{c.name}</p>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-[#5f6368] shrink-0 ml-4">{c.dueLabel}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : activeNav === 'archived' ? (
            <div className="max-w-3xl mx-auto py-16 text-center space-y-2">
              <p className="text-base font-medium text-[#3c4043]">No archived classes</p>
              <p className="text-sm text-[#5f6368]">Your active classes are shown on the Home page.</p>
              <button
                type="button"
                onClick={() => setActiveNav('home')}
                className="mt-3 px-4 py-2 rounded-md bg-[#1a73e8] text-white text-sm font-medium cursor-pointer"
              >
                Go to Home
              </button>
            </div>
          ) : (
            <div className="max-w-[1360px] mx-auto">
              {/* Subheader Row: "Classes" + "+ Add class" */}
              <div className="flex items-center justify-between mb-5">
                <h1 className="text-[22px] font-normal text-[#3c4043] tracking-tight">Classes</h1>
                <button
                  type="button"
                  onClick={() => setActiveNav('todo')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-medium text-[#1a73e8] hover:bg-[#e8f0fe] transition-colors cursor-pointer"
                >
                  <Plus size={16} />
                  <span>Add class</span>
                </button>
              </div>

              {/* Modern Classroom 4-Column Card Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {CLASSROOM_MOCK_COURSES.map((course) => (
                  <div
                    key={course.id}
                    className="rounded-lg border border-[#dadce0] bg-white overflow-hidden hover:shadow-[0_1px_3px_0_rgba(60,64,67,0.3),0_4px_8px_3px_rgba(60,64,67,0.15)] transition-shadow flex flex-col h-[296px]"
                  >
                    {/* Top Illustrated Banner Header + Overlapping Circular Avatar */}
                    <div
                      onClick={() => setActiveNav(course.id)}
                      className={`relative h-[100px] px-4 pt-3.5 pb-3 bg-gradient-to-br ${course.bannerBg} flex flex-col justify-between cursor-pointer ${
                        course.darkText ? 'text-[#202124]' : 'text-white'
                      }`}
                    >
                      <ClassroomBannerArtwork motif={course.motif} />

                      <div className="relative z-10 min-w-0 pr-2">
                        <p className="text-[20px] font-normal truncate leading-tight hover:underline">
                          {course.name}
                        </p>
                        {course.section && (
                          <p className="text-[13px] opacity-90 truncate mt-0.5 leading-tight">
                            {course.section}
                          </p>
                        )}
                      </div>

                      <p className="relative z-10 text-[12px] opacity-90 truncate pr-20">
                        {course.teacher}
                      </p>

                      {/* Overlapping Initial Circle Avatar */}
                      <div
                        className="absolute right-4 -bottom-[36px] w-[72px] h-[72px] rounded-full text-white text-[32px] font-normal flex items-center justify-center shadow-sm z-20"
                        style={{ backgroundColor: course.avatarBg }}
                      >
                        {course.initial}
                      </div>
                    </div>

                    {/* Card Middle Body */}
                    <div
                      onClick={() => setActiveNav(course.id)}
                      className="flex-1 px-4 pt-4 pb-3 pr-20 flex flex-col justify-start text-left cursor-pointer"
                    >
                      {course.assignment && (
                        <div className="mt-1">
                          <p className="text-[12px] font-medium text-[#5f6368]">
                            {course.dueLabel}
                          </p>
                          <p className="text-[13px] text-[#3c4043] hover:underline line-clamp-2 mt-0.5 leading-snug">
                            {course.assignment}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Card Footer with 3 Classic Classroom Action Icons */}
                    <div className="h-[52px] px-2.5 border-t border-[#e0e0e0] flex items-center justify-end gap-0.5 text-[#5f6368] shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveNav('todo')}
                        className="w-9 h-9 rounded-full hover:bg-[#f1f3f4] flex items-center justify-center transition-colors cursor-pointer"
                        title={`Open your work for ${course.name}`}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="4" y="4" width="16" height="16" rx="2" />
                          <circle cx="12" cy="10" r="2.2" />
                          <path d="M8.5 16.5c0-1.8 1.6-2.8 3.5-2.8s3.5 1 3.5 2.8" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveNav(course.id)}
                        className="w-9 h-9 rounded-full hover:bg-[#f1f3f4] flex items-center justify-center transition-colors cursor-pointer"
                        title={`Open folder for ${course.name}`}
                      >
                        <Folder size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveNav(course.id)}
                        className="w-9 h-9 rounded-full hover:bg-[#f1f3f4] flex items-center justify-center transition-colors cursor-pointer"
                        title="More options"
                      >
                        <MoreVertical size={18} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Bottom-Right Classic Classroom Help Icon */}
      <button
        type="button"
        onClick={onDismiss}
        className="fixed bottom-4 right-5 z-30 w-9 h-9 rounded-full bg-white hover:bg-[#f1f3f4] text-[#5f6368] flex items-center justify-center cursor-pointer"
        title={`Help & Feedback (Press ${shortcutText} to return)`}
      >
        <HelpCircle size={20} />
      </button>

      {/* Subtle Floating Return & Re-enable Sound Action Bar */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 px-4 flex justify-center pointer-events-none">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 px-4 py-2 rounded-full bg-white/95 backdrop-blur-md border border-[#dadce0] shadow-lg">
          <span className="text-xs text-[#5f6368] whitespace-nowrap">
            {teacherLeakReason ? 'Shield active · Sound muted' : `Sound muted · ${shortcutText}`}
          </span>
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Volume2 size={14} />
            <span>Return to GalaxyTok &amp; Re-enable Sound</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function AnimatedPreviewDisclaimer() {
  return (
    <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-2 flex items-center gap-2 text-[11px] text-cyan-700 dark:text-cyan-300">
      <Film size={13} className="text-cyan-500 shrink-0" />
      <span>
        <strong>Animated UI Notice:</strong> This animation is not 100% accurate and will be replaced with an actual video soon.
      </span>
    </div>
  );
}

function TeacherLeakAnimatedPreview() {
  return (
    <div className="relative h-44 rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-800 p-3 flex items-center justify-center select-none">
      {/* Simulated GalaxyTok feed underneath + Camera Teacher lens indicator */}
      <div className="w-full h-full rounded-xl bg-gradient-to-br from-purple-950/60 via-zinc-900 to-zinc-950 border border-white/5 p-3 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold text-zinc-400 flex items-center gap-1.5">
            <Camera size={11} className="text-sky-400" />
            <span>Camera Teacher Detector</span>
          </span>
          <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Scanning
          </span>
        </div>
        <div className="h-14 rounded-lg bg-white/5 border border-white/5 flex items-center px-3 gap-2">
          <Play size={14} className="text-purple-400" />
          <div className="space-y-1 flex-1">
            <div className="h-2 w-24 rounded bg-white/15" />
            <div className="h-1.5 w-16 rounded bg-white/10" />
          </div>
        </div>
      </div>

      {/* Step 1: Small black "Teacher Leak" box */}
      <motion.div
        animate={{
          opacity: [0, 0, 1, 1, 0, 0, 0],
          scale: [0.6, 0.6, 1, 1, 0.85, 0.6, 0.6],
        }}
        transition={{ duration: 6, repeat: Infinity, times: [0, 0.15, 0.22, 0.35, 0.4, 0.9, 1] }}
        className="absolute px-3 py-1.5 rounded-lg bg-black border border-white/25 text-white text-[11px] font-black uppercase tracking-wider shadow-2xl"
      >
        Teacher Leak
      </motion.div>

      {/* Step 2: Zooms into Full-screen Red "Teacher Screen Leak" + Grey subtext */}
      <motion.div
        animate={{
          opacity: [0, 0, 0, 1, 1, 0, 0],
          scale: [0.25, 0.25, 0.25, 1, 1, 1.05, 0.25],
        }}
        transition={{ duration: 6, repeat: Infinity, times: [0, 0.33, 0.37, 0.45, 0.68, 0.74, 1] }}
        className="absolute inset-0 bg-black flex flex-col items-center justify-center p-3 text-center"
      >
        <p className="text-red-600 font-black text-lg tracking-tight uppercase">Teacher Screen Leak</p>
        <p className="text-zinc-400 text-[10px] font-medium mt-1">Taking you to an Educational Site Quickly!!</p>
      </motion.div>

      {/* Step 3: Classroom Cover Ready */}
      <motion.div
        animate={{
          opacity: [0, 0, 0, 0, 1, 1, 0],
        }}
        transition={{ duration: 6, repeat: Infinity, times: [0, 0.68, 0.72, 0.74, 0.78, 0.94, 1] }}
        className="absolute inset-0 bg-[#f8f9fa] text-[#3c4043] flex flex-col justify-between p-3"
      >
        <div className="flex items-center justify-between border-b border-zinc-200 pb-1.5">
          <span className="text-[11px] font-bold text-[#137333]">Google Classroom</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 font-bold">Muted</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 flex-1 py-2">
          <div className="rounded bg-[#1967d2] p-1.5 text-white text-[9px] font-bold">AP CS A</div>
          <div className="rounded bg-[#137333] p-1.5 text-white text-[9px] font-bold">World History</div>
        </div>
        <div className="mx-auto px-2.5 py-1 rounded-md bg-[#1967d2] text-white text-[9px] font-bold">
          Return to GalaxyTok
        </div>
      </motion.div>
    </div>
  );
}

function BossKeyAnimatedPreview() {
  return (
    <div className="relative h-44 rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-800 p-3 flex flex-col justify-between select-none">
      {/* Key press indicator */}
      <div className="flex items-center justify-between z-10">
        <span className="text-[10px] font-bold text-zinc-400">Instant Switch</span>
        <motion.div
          animate={{ scale: [1, 0.86, 1, 1, 0.86, 1] }}
          transition={{ duration: 4.5, repeat: Infinity, times: [0, 0.25, 0.35, 0.7, 0.8, 0.9] }}
          className="px-2 py-0.5 rounded-md bg-zinc-800 border border-zinc-600 text-[10px] font-mono font-bold text-white shadow"
        >
          ` / Tab
        </motion.div>
      </div>

      <div className="relative flex-1 mt-2 rounded-xl overflow-hidden border border-white/10">
        {/* GalaxyTok Feed */}
        <div className="absolute inset-0 bg-gradient-to-br from-fuchsia-950/60 to-zinc-900 p-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-black text-white">GalaxyTok Feed</p>
            <p className="text-[9px] text-zinc-400">Audio Playing</p>
          </div>
          <Volume2 size={16} className="text-pink-400" />
        </div>

        {/* Classroom Screen sliding over */}
        <motion.div
          animate={{ y: ['100%', '100%', '0%', '0%', '100%'] }}
          transition={{ duration: 4.5, repeat: Infinity, times: [0, 0.24, 0.38, 0.78, 0.92] }}
          className="absolute inset-0 bg-white text-zinc-800 p-2.5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-[#1967d2]">Classroom · Home</span>
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600">Sound Off</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <div className="h-9 rounded bg-[#1967d2]" />
            <div className="h-9 rounded bg-[#137333]" />
            <div className="h-9 rounded bg-[#e37400]" />
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function ShakeShieldAnimatedPreview() {
  return (
    <div className="relative h-44 rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-800 p-3 flex items-center justify-center select-none">
      <motion.div
        animate={{
          rotate: [0, -14, 14, -12, 12, 0, 0],
          x: [0, -6, 6, -5, 5, 0, 0],
        }}
        transition={{ duration: 3.6, repeat: Infinity, times: [0, 0.12, 0.24, 0.36, 0.48, 0.6, 1] }}
        className="w-20 h-32 rounded-2xl border-2 border-zinc-600 bg-zinc-900 p-2 flex flex-col justify-between shadow-xl relative"
      >
        <div className="w-6 h-1 rounded-full bg-zinc-700 mx-auto" />
        <motion.div
          animate={{
            backgroundColor: ['#3b0764', '#3b0764', '#065f46', '#065f46', '#3b0764'],
          }}
          transition={{ duration: 3.6, repeat: Infinity, times: [0, 0.45, 0.55, 0.88, 1] }}
          className="flex-1 my-1.5 rounded-lg flex flex-col items-center justify-center text-center p-1"
        >
          <Smartphone size={16} className="text-white mb-1" />
          <span className="text-[8px] font-black uppercase text-white/90 leading-tight">
            Shake Mobile
          </span>
        </motion.div>
        <div className="w-4 h-4 rounded-full border border-zinc-700 mx-auto" />
      </motion.div>

      <motion.div
        animate={{ opacity: [0, 0, 1, 1, 0], scale: [0.85, 0.85, 1, 1, 0.9] }}
        transition={{ duration: 3.6, repeat: Infinity, times: [0, 0.45, 0.58, 0.88, 1] }}
        className="ml-4 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold"
      >
        Classroom Locked!
      </motion.div>
    </div>
  );
}

function PrivacyBlurAnimatedPreview() {
  return (
    <div className="relative h-44 rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-800 p-3 flex flex-col justify-between select-none">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold text-zinc-400">Cursor-Off + DM Shield</span>
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-cyan-300 border border-zinc-700">Auto Blur</span>
      </div>

      <motion.div
        animate={{ filter: ['blur(0px)', 'blur(0px)', 'blur(6px)', 'blur(6px)', 'blur(0px)'] }}
        transition={{ duration: 5, repeat: Infinity, times: [0, 0.3, 0.45, 0.78, 0.92] }}
        className="space-y-2 my-auto"
      >
        <div className="w-4/5 rounded-xl bg-purple-600/30 border border-purple-500/30 px-2.5 py-1.5 text-[10px] text-white font-medium">
          Feed &amp; Page clear while cursor is inside
        </div>
        <div className="ml-auto w-3/4 rounded-xl bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-[10px] text-zinc-200 font-medium">
          Cursor leaves site → whole page blurs
        </div>
      </motion.div>

      <motion.div
        animate={{
          x: [40, 40, 175, 175, 40],
          y: [-8, -8, 12, 12, -8],
        }}
        transition={{ duration: 5, repeat: Infinity, times: [0, 0.25, 0.42, 0.75, 0.92] }}
        className="self-start text-[9px] font-bold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-full"
      >
        Cursor off site → Blurred
      </motion.div>
    </div>
  );
}

function TabCloakerAnimatedPreview() {
  const tabs = ['Home - Classroom', 'Untitled document - Google Docs', 'Dashboard - Canvas'];
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setIdx((prev) => (prev + 1) % tabs.length);
    }, 1800);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="relative h-44 rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-800 p-3 flex flex-col justify-center gap-3 select-none">
      <div className="rounded-xl bg-zinc-900 border border-zinc-700 overflow-hidden shadow-lg">
        <div className="bg-zinc-800 px-2.5 pt-2 flex items-center gap-1.5">
          <div className="px-3 py-1.5 rounded-t-lg bg-zinc-900 text-white text-[10px] font-semibold flex items-center gap-2 border-t border-x border-zinc-700 min-w-0 max-w-full">
            <BookOpen size={11} className="text-emerald-400 shrink-0" />
            <motion.span
              key={tabs[idx]}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="truncate"
            >
              {tabs[idx]}
            </motion.span>
          </div>
          <div className="px-2 py-1 text-[9px] text-zinc-500">New Tab</div>
        </div>
        <div className="px-3 py-2 flex items-center gap-2 text-[10px] text-zinc-400">
          <Lock size={11} className="text-emerald-400" />
          <span className="truncate font-mono">classroom.google.com/u/0/h</span>
        </div>
      </div>
      <p className="text-[10px] text-center text-zinc-400 font-medium">
        Browser tab title &amp; icon disguise automatically
      </p>
    </div>
  );
}

function Windows11AnimatedPreview() {
  return (
    <div className="relative h-44 rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-800 p-3 flex flex-col justify-between select-none">
      <div className="relative flex-1 rounded-xl overflow-hidden border border-sky-500/30 bg-gradient-to-br from-sky-900 via-blue-950 to-slate-950 p-2.5 flex flex-col justify-between">
        {/* Top-left staff 3-line icon */}
        <div className="flex items-center justify-between">
          <motion.div
            animate={{ scale: [1, 1.18, 1] }}
            transition={{ duration: 2.2, repeat: Infinity }}
            className="w-6 h-6 rounded-md bg-black/50 border border-white/25 flex items-center justify-center text-white"
            title="Staff-only return toggle"
          >
            <Menu size={12} />
          </motion.div>
          <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30">
            Staff PIN Protected
          </span>
        </div>

        {/* Floating Windows 11 Start Grid */}
        <motion.div
          animate={{ y: [6, 0, 6], opacity: [0.85, 1, 0.85] }}
          transition={{ duration: 3, repeat: Infinity }}
          className="mx-auto w-28 rounded-lg bg-slate-900/90 border border-white/15 p-2 grid grid-cols-4 gap-1 shadow-xl"
        >
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-3 rounded-sm bg-sky-400/60" />
          ))}
        </motion.div>

        {/* Taskbar */}
        <div className="h-4 rounded bg-black/60 border border-white/10 flex items-center justify-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-[2px] bg-sky-400" />
          <div className="w-8 h-1.5 rounded-full bg-white/30" />
        </div>
      </div>
    </div>
  );
}

export function TeacherBypassToolsPage() {
  const { privacyBlurAutoOnLeave, setPrivacyBlurAutoOnLeave, panicKeyMode } = useAppStore();

  const triggerEvent = (eventName: string) => {
    window.dispatchEvent(new CustomEvent(eventName));
  };

  return (
    <div className="w-full h-full overflow-y-auto px-4 sm:px-8 py-6 pb-28 md:pb-12">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5 mb-2">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-red-600 via-purple-600 to-cyan-500 flex items-center justify-center text-white shadow-lg shadow-red-600/25">
                <ShieldCheck size={22} />
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-zinc-900 dark:text-white">
                Teacher Bypass/Tools
              </h1>
              <span className="px-2.5 py-0.5 rounded-md bg-red-600 text-white text-xs font-black uppercase tracking-wider shadow-sm">
                BETA
              </span>
            </div>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl">
              Explore every GalaxyTok classroom stealth tool, learn what each protection does, test it live, and preview animated UI demonstrations.
            </p>
          </div>

          <button
            type="button"
            onClick={() => triggerEvent('galaxytok:open-security-shield')}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:brightness-110 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-purple-600/25 cursor-pointer flex items-center gap-2 shrink-0"
          >
            <Sliders size={15} />
            <span>Open Security Settings</span>
          </button>
        </div>

        {/* Showcase Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* 1. Camera Teacher & Auto Leak Detector */}
          <div className="md:col-span-2 rounded-3xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col gap-3.5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-500/15 text-red-500 flex items-center justify-center shrink-0">
                  <Camera size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-black text-zinc-900 dark:text-white">Camera Teacher &amp; Auto Leak Detector</h2>
                    <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-black uppercase">BETA</span>
                  </div>
                  <p className="text-[11px] font-mono text-zinc-500">Shortcut: Shift + ~ · Background + Opt-in Camera Detector</p>
                </div>
              </div>
            </div>

            {/* Camera Disclaimer ABOVE the Camera Detector */}
            <div className="rounded-2xl border border-amber-500/45 bg-amber-500/10 p-3.5 flex items-start gap-3">
              <Camera size={18} className="text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-xs font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Camera Disclaimer
                </p>
                <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  Optional Camera Approach Motion Guard is <strong>OFF by default</strong> and only runs locally in your browser if you turn it on and grant camera access. No images or video are ever recorded, stored, or uploaded. Because it checks rough pixel motion changes, it may falsely trigger on you, other students walking behind you, or sudden lighting changes.
                </p>
              </div>
            </div>

            {/* Animated Disclaimer ABOVE the UI animation */}
            <AnimatedPreviewDisclaimer />

            {/* Camera Teacher Detector Animation */}
            <TeacherLeakAnimatedPreview />

            {/* Red BETA Disclaimer UNDER the Camera Teacher */}
            <div className="rounded-2xl border-2 border-red-500/70 bg-red-500/10 p-3.5 flex items-start gap-3">
              <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-black uppercase tracking-wider shrink-0 mt-0.5">
                BETA
              </span>
              <div className="space-y-0.5">
                <p className="text-xs sm:text-sm font-black text-red-600 dark:text-red-400">
                  This feature is still work in progress, and might detect you as an teacher or other students.
                </p>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  Automatic &amp; camera detection signals are actively being tuned—use manual Boss Key shortcuts whenever you want zero false triggers.
                </p>
              </div>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Runs in the background checking for classroom monitoring overlays, split-screen lock events, and optional camera motion. When triggered, a black <strong>&ldquo;Teacher Leak&rdquo;</strong> box zooms full-screen into bold red <strong>&ldquo;Teacher Screen Leak&rdquo;</strong> + <em>&ldquo;Taking you to an Educational Site Quickly!!&rdquo;</em>, mutes sound, opens Google Classroom after 2 seconds, and leaves the fake Classroom return screen ready.
            </p>

            <div className="mt-auto flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => triggerEvent('galaxytok:trigger-teacher-leak')}
                className="flex-1 py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black transition-colors cursor-pointer"
              >
                Test Teacher Leak Shield
              </button>
              <button
                type="button"
                onClick={() => triggerEvent('galaxytok:open-security-shield')}
                className="py-2.5 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-bold transition-colors cursor-pointer"
              >
                Configure Camera &amp; Detector
              </button>
            </div>
          </div>

          {/* 2. Boss Key */}
          <div className="rounded-3xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col gap-3.5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                  <BookOpen size={18} />
                </div>
                <div>
                  <h2 className="text-base font-black text-zinc-900 dark:text-white">Boss Key (Instant Classroom Cover)</h2>
                  <p className="text-[11px] font-mono text-zinc-500">
                    Shortcut: {panicKeyMode === 'both' ? '` or Tab' : panicKeyMode === 'backquote' ? '`' : 'Tab'}
                  </p>
                </div>
              </div>
            </div>

            <AnimatedPreviewDisclaimer />
            <BossKeyAnimatedPreview />

            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Instantly hides GalaxyTok under a realistic Google Classroom dashboard, pauses active videos or games, and mutes every tab sound with one keypress. Press the shortcut again or click <strong>Return to GalaxyTok &amp; Re-enable Sound</strong> when clear.
            </p>

            <div className="mt-auto flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => triggerEvent('galaxytok:activate-boss-key')}
                className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition-colors cursor-pointer"
              >
                Activate Boss Key Cover
              </button>
            </div>
          </div>

          {/* 3. Device Shake Shield */}
          <div className="rounded-3xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col gap-3.5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                  <Smartphone size={18} />
                </div>
                <div>
                  <h2 className="text-base font-black text-zinc-900 dark:text-white">Device Shake Shield (Mobile Only)</h2>
                  <p className="text-[11px] font-mono text-zinc-500">Trigger: Physical Device Shake</p>
                </div>
              </div>
            </div>

            <AnimatedPreviewDisclaimer />
            <ShakeShieldAnimatedPreview />

            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Built exclusively for phones and tablets using motion sensors—shaking your physical device quickly (not a mouse cursor) immediately mutes audio and swaps to the Google Classroom cover.
            </p>

            <div className="mt-auto flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => triggerEvent('galaxytok:open-security-shield')}
                className="flex-1 py-2.5 px-3 rounded-xl bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white text-xs font-black transition-colors cursor-pointer"
              >
                Manage Shake Shield
              </button>
            </div>
          </div>

          {/* 4. Cursor-Off Blur & Private DM Blur */}
          <div className="rounded-3xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col gap-3.5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-500/15 text-purple-500 flex items-center justify-center shrink-0">
                  <EyeOff size={18} />
                </div>
                <div>
                  <h2 className="text-base font-black text-zinc-900 dark:text-white">Cursor-Off &amp; Private DM Blur</h2>
                  <p className="text-[11px] font-mono text-zinc-500">Default: Active · Manual Lock: Alt + B</p>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${privacyBlurAutoOnLeave ? 'bg-purple-600 text-white' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'}`}>
                {privacyBlurAutoOnLeave ? 'On (Default)' : 'Off · DM Safe'}
              </span>
            </div>

            <AnimatedPreviewDisclaimer />
            <PrivacyBlurAnimatedPreview />

            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Active by default: stays crystal clear while you browse, and automatically blurs the page whenever your cursor leaves the site. Turning it off stops cursor-off page blur while <strong>DM Blur always stays ON</strong> so others stay safe from screenshots.
            </p>

            <div className="mt-auto flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPrivacyBlurAutoOnLeave(!privacyBlurAutoOnLeave)}
                className="flex-1 py-2.5 px-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black transition-colors cursor-pointer"
              >
                {privacyBlurAutoOnLeave ? 'Turn Off Cursor-Off Blur (Keep DM Blur)' : 'Turn On Cursor-Off Blur (Default)'}
              </button>
            </div>
          </div>

          {/* 5. Tab Title & Icon Stealth Cloaker */}
          <div className="rounded-3xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col gap-3.5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/15 text-cyan-500 flex items-center justify-center shrink-0">
                  <Lock size={18} />
                </div>
                <div>
                  <h2 className="text-base font-black text-zinc-900 dark:text-white">Tab Title &amp; Icon Stealth Cloaker</h2>
                  <p className="text-[11px] font-mono text-zinc-500">Preset Tab Disguises</p>
                </div>
              </div>
            </div>

            <AnimatedPreviewDisclaimer />
            <TabCloakerAnimatedPreview />

            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Changes your browser tab&apos;s title and favicon icon to look like Google Classroom, Google Docs, Google Drive, Canvas, or Khan Academy so a quick glance at your open tabs never gives away GalaxyTok.
            </p>

            <div className="mt-auto flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => triggerEvent('galaxytok:open-security-shield')}
                className="flex-1 py-2.5 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-black transition-colors cursor-pointer"
              >
                Pick Tab Disguise
              </button>
            </div>
          </div>

          {/* 6. Global Windows 11 Mode */}
          <div className="md:col-span-2 rounded-3xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col gap-3.5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-500 flex items-center justify-center shrink-0">
                  <Monitor size={18} />
                </div>
                <div>
                  <h2 className="text-base font-black text-zinc-900 dark:text-white">Global Windows 11 Mode</h2>
                  <p className="text-[11px] font-mono text-zinc-500">Staff / Owner PIN Controlled</p>
                </div>
              </div>
            </div>

            <AnimatedPreviewDisclaimer />
            <Windows11AnimatedPreview />

            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              When activated by Staff/Owners with a PIN in the Moderation Panel, GalaxyTok pauses all feeds site-wide for every visitor and renders an interactive Windows 11 desktop instead—while a hidden top-left 3-line icon lets authorized staff switch back anytime.
            </p>

            <div className="mt-auto flex items-center justify-between pt-1 text-[11px] font-bold text-zinc-500">
              <span>Managed inside Moderation Panel with PIN</span>
              <Link to="/admin" className="text-blue-500 hover:underline">
                Staff Panel →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

