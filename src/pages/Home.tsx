import React, { useEffect, useState, useRef } from 'react';
import { 
  getVideos, getUsers, getUser, getCachedUserById, saveUsers, saveVideos, incrementVideoView, updateVideo,
  ensureVideoInDB, addMessage, addNotifications,
  subscribeToVideo, deleteVideoFromDB, getCachedAppSettings, subscribeToAppSettings,
  updateUser, createWatchParty, joinWatchParty, subscribeToWatchParty, updateWatchPartyState,
  doc, getDoc, db, isFirebasePartDisabledNow, FIREBASE_OUTAGE_MESSAGE
} from '../lib/db';
import { Video, User, WatchParty } from '../types';
import { useAppStore } from '../store';
import { 
  Heart, MessageCircle, Share2, Music, Bookmark, Eye, Loader2, Flag, 
  User as UserIcon, Sparkles, Trash2, Image as ImageIcon, Users, Lock, AlertCircle, Maximize2, Tv, UserCheck, Search, Compass
} from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Comments } from '../components/Comments';
import { AIChatPanel } from '../components/AIChatPanel';
import { StoriesBar } from '../components/StoriesBar';
import { HolographicBadge, CentralProBadge, LikeParticles, AmbientGlow, ProfileHoverCard } from '../components/UIPolish';
import { isFriend, isUserOnline } from '../lib/utils';
import YouTube, { YouTubeEvent, YouTubeProps } from 'react-youtube';
import { getReports, saveReports } from '../lib/db';
import { normalizeYoutubeShorts } from '../lib/feed';
import { FALLBACK_VIDEOS } from '../lib/fallbackVideos';

const DEFAULT_LIFE_HACK_QUERIES = [
  'clever everyday life hacks shorts',
  'useful DIY room and desk life hacks',
  'genius phone and tech life hacks',
  'smart school and study life hacks',
  'simple kitchen and home life hacks'
];

const DEFAULT_LIFE_HACK_VIDEOS = [
  { videoId: '7eJv7ttdezs', title: 'Smart Life Hacks That Will Simplify Your Life', channelTitle: '5-Minute Crafts', channelId: 'UC295-Dw_tDNtZXFeAPAW6Aw' },
  { videoId: 'BgNK72IBgNA', title: 'Simple Life Hacks That Will Change Your Life | DIY Life Hacks', channelTitle: 'Blossom', channelId: 'UC2WHjPDvbE6O328n17ZGcfg' },
  { videoId: '_jjdXWhH0oY', title: 'From Clumsy To Graceful! Useful DIY Life Hacks', channelTitle: 'Blossom', channelId: 'UC2WHjPDvbE6O328n17ZGcfg' },
  { videoId: 'qlPyP4jnKT8', title: 'Super Cool Old School DIY Hacks That Deserve A Comeback', channelTitle: 'Blossom', channelId: 'UC2WHjPDvbE6O328n17ZGcfg' },
  { videoId: 'j9Sz_IYJUeo', title: 'DIY Easy Hacks | Incredible Everyday Life Hacks', channelTitle: 'Blossom', channelId: 'UC2WHjPDvbE6O328n17ZGcfg' },
  { videoId: 'L_LUpnjgPso', title: 'Most Satisfying Everyday Moments & Tricks', channelTitle: 'Satisfying Daily', channelId: 'UCsatisfyingdaily' }
];

const SONGS = [
  { id: '1', name: 'Summer Vibes', artist: 'Lofi Girl', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3' },
  { id: '2', name: 'Drift Phonk', artist: 'KORDHELL', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3' },
  { id: '3', name: 'Chill Beats', artist: 'NCS', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3' },
  { id: '4', name: 'Glitch Mode', artist: 'Hacker Core', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3' }
];

const failedMediaUrls = new Set<string>();

export function Home() {
  const { currentUser, introPhase, setIntroPhase, isLoading, setShowAuthModal } = useAppStore();
  const { videoId } = useParams<{ videoId?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const feedParam = new URLSearchParams(location.search).get('feed');
  const feedMode: 'for_you' | 'following' | 'friends' =
    feedParam === 'following' ? 'following' : feedParam === 'friends' ? 'friends' : 'for_you';
  const feedModeRef = useRef(feedMode);
  feedModeRef.current = feedMode;
  const [videos, setVideos] = useState<(Video & { user: User; feedId: string })[]>([]);
  const [loading, setLoading] = useState(true);

  // Watch Party State
  const [activePartyId, setActivePartyId] = useState<string | null>(new URLSearchParams(window.location.search).get('partyId'));
  const [partyData, setPartyData] = useState<WatchParty | null>(null);
  const [isPartyHost, setIsPartyHost] = useState(false);
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);

  const [loadingBatch, setLoadingBatch] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [youtubeOverloaded, setYoutubeOverloaded] = useState(false);
  const [serverCrashed, setServerCrashed] = useState(false);
  const [ytPageToken, setYtPageToken] = useState('');
  const seenFeedIds = useRef<Set<string>>(new Set());
  const advanceRequested = useRef(false);
  const lastScrollTop = useRef(0);
  const guestSwipeCount = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsub = subscribeToAppSettings((settings) => {
      setServerCrashed(settings.serverCrashed);
    });
    return () => unsub();
  }, []);

  const fetchBatch = async (isRefresh = false) => {
    const activeFeedMode = feedModeRef.current;
    if (activeFeedMode === 'friends') {
      setLoadingBatch(false);
      setLoading(false);
      setRefreshing(false);
      setHasMore(false);
      return;
    }

    if (loadingBatch) return;
    
    // Check for guest swipe limit
    if (activeFeedMode === 'for_you' && !currentUser && guestSwipeCount.current >= 10) {
      setShowAuthModal(true);
      return;
    }

    if (!isRefresh && !advanceRequested.current) return;
    setLoadingBatch(true);
    advanceRequested.current = false;
    
    try {
      const allDbVideos = await getVideos();
      const allUsers = await getUsers();

      // FOLLOWING FEED: ONLY videos made by creators the current user follows
      if (activeFeedMode === 'following') {
        if (!currentUser) {
          setVideos([]);
          setHasMore(false);
          return;
        }
        const followingIds = new Set(Array.isArray(currentUser.following) ? currentUser.following : []);
        const followedVideos = allDbVideos
          .filter((video) => {
            if (video.isYouTube || video.isRemoved) return false;
            if (!followingIds.has(video.userId)) return false;
            if (video.videoUrl && failedMediaUrls.has(video.videoUrl)) return false;

            const isStaff = currentUser.role === 'owner' || currentUser.role === 'staff';
            if (video.visibility === 'only_you' && !isStaff) return false;
            if (video.visibility === 'friends' && !isStaff) {
              const videoAuthor = allUsers.find((u) => u.id === video.userId);
              if (!isFriend(currentUser, videoAuthor)) return false;
            }
            return true;
          })
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
          .map((v) => ({
            ...v,
            videoUrl: v.videoData ? URL.createObjectURL(v.videoData) : v.videoUrl,
            user: allUsers.find((u) => u.id === v.userId) || ({} as User),
            feedId: `fol_${v.id}`
          }));

        setVideos(followedVideos);
        setHasMore(false);
        return;
      }

      const currentCount = videos.length;
      let targetType: 'ugv' | 'youtube' = 'youtube';

      // Interleaved Logic: YT (0) -> VIDEO (1) -> YT (2) -> VIDEO (3) -> YT (4) -> VIDEO (5) -> Random (6+)
      if (currentCount % 2 === 0) {
        targetType = 'youtube';
      } else {
        targetType = 'ugv';
      }

      const localViewed = (() => {
        try {
          const shared = JSON.parse(localStorage.getItem('viewedVideos') || '[]') as string[];
          const userViewed = currentUser ? JSON.parse(localStorage.getItem(`viewedVideos_${currentUser.id}`) || '[]') as string[] : [];
          return Array.from(new Set([...shared, ...userViewed]));
        }
        catch { return []; }
      })();
      const unseenUgvs = allDbVideos.filter(video => {
        if (video.isYouTube || video.isRemoved || seenFeedIds.current.has(video.id) || (localViewed || []).includes(video.id)) return false;
        if (video.videoUrl && failedMediaUrls.has(video.videoUrl)) return false;

        // Post Visibility & Friendship check
        const isAuthor = currentUser?.id === video.userId;
        const isStaff = currentUser?.role === 'owner' || currentUser?.role === 'staff';
        if (video.visibility === 'only_you' && !isAuthor && !isStaff) return false;
        if (video.visibility === 'friends' && !isAuthor && !isStaff) {
          const videoAuthor = allUsers.find(u => u.id === video.userId);
          if (!isFriend(currentUser, videoAuthor)) return false;
        }

        return !currentUser || !(video.viewedBy || []).includes(currentUser.id);
      }).map(v => ({
        ...v,
        videoUrl: v.videoData ? URL.createObjectURL(v.videoData) : v.videoUrl,
        user: allUsers.find(u => u.id === v.userId) || ({} as User)
      }));

      let nextVideo: Video & { user: User } | undefined = targetType === 'ugv' 
        ? (unseenUgvs.length > 0 
            ? unseenUgvs[Math.floor(Math.random() * unseenUgvs.length)]
            : FALLBACK_VIDEOS[Math.floor(Math.random() * FALLBACK_VIDEOS.length)])
        : undefined;

      let nextYtPageToken = ytPageToken;

      if (!nextVideo) {
        try {
          const settings = getCachedAppSettings();
          let feedItems: Array<{videoId?: string; title?: string; channelTitle?: string; channelId?: string}> = [];
          const hasChosenInterests = Boolean(currentUser?.interests && currentUser.interests.length > 0);
          const allowMusic = Boolean(currentUser?.interests?.some((i) => /music|dance/i.test(i)));
          
          let staticResponseOk = false;
          if (settings.useCache) {
            const staticResponse = await fetch('./youtube-feed.json', {cache: 'no-store'});
            if (staticResponse.ok) {
              const data = await staticResponse.json();
              if (Array.isArray(data.videos) && data.videos.length > 0) {
                feedItems = data.videos;
                setYoutubeOverloaded(Boolean(data.overloaded));
                staticResponseOk = true;
              }
            }
          }

          if (!staticResponseOk) {
            let fetchUrl = '/api/youtube-shorts';
            if (hasChosenInterests) {
              const randomInterest = currentUser!.interests![Math.floor(Math.random() * currentUser!.interests!.length)];
              let enhancedQuery = randomInterest + ' viral shorts 2026';
              if (/funny|comedy|humor|laughs/i.test(randomInterest)) {
                enhancedQuery = 'top tier clever comedy memes 2026';
              }
              fetchUrl += `?q=${encodeURIComponent(enhancedQuery)}`;
            } else {
              // Guests or logged-in users who haven't chosen interests get Life Hacks (no cringe music songs)
              const lifeHackQuery = DEFAULT_LIFE_HACK_QUERIES[Math.floor(Math.random() * DEFAULT_LIFE_HACK_QUERIES.length)];
              fetchUrl += `?q=${encodeURIComponent(lifeHackQuery)}`;
            }
            
            const localResponse = await fetch(fetchUrl);
            if (localResponse.ok) {
              const data = await localResponse.json();
              feedItems = normalizeYoutubeShorts(data.items || [], seenFeedIds.current, { allowMusic }).map((item: any) => ({
                videoId: item.id.videoId,
                title: item.snippet.title,
                channelTitle: item.snippet.channelTitle,
                channelId: item.snippet.channelId
              }));
              setYoutubeOverloaded(false);
            } else {
              feedItems = DEFAULT_LIFE_HACK_VIDEOS;
              setYoutubeOverloaded(false);
            }
          }
          let validItems = feedItems.filter((item: {videoId?: string}) => item.videoId && !seenFeedIds.current.has(`yt_${item.videoId}`));
          if (validItems.length === 0 && feedItems.length > 0) {
            seenFeedIds.current.clear();
            validItems = feedItems.filter((item: {videoId?: string}) => item.videoId);
          }
          const valid = validItems.length > 0 ? validItems[Math.floor(Math.random() * validItems.length)] : undefined;
          if (valid) {
            nextYtPageToken = '';
            const cleanedTitle = (valid.title || '')
              .replace(/#shorts?\b/gi, '')
              .replace(/#youtubeshorts?\b/gi, '')
              .replace(/#youtube\b/gi, '')
              .trim();

            nextVideo = {
              id: `yt_${valid.videoId}`,
              userId: 'galaxytok_creator', 
              videoUrl: '', 
              description: cleanedTitle || 'Life Hack on GalaxyTok',
              tags: hasChosenInterests ? ['#viral', '#trending', '#galaxytok'] : ['#lifehacks', '#tips', '#galaxytok'], 
              likes: [], 
              comments: [], 
              timestamp: Date.now(),
              views: 0, 
              filter: '', 
              isYouTube: true, 
              youtubeId: valid.videoId,
              user: {
                id: 'galaxytok_creator', 
                email: `${valid.channelId}@galaxytok.local`, 
                username: valid.channelTitle,
                handle: valid.channelTitle.replace(/\s+/g, '').toLowerCase().slice(0, 18),
                avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${valid.channelId}`,
                bio: 'GalaxyTok Creator', 
                following: [], 
                followers: [], 
                isPrivate: false
              }
            };
          }
        } catch (error) {
          console.warn('YouTube Shorts request failed', error);
        }
      }

      if (!nextVideo) {
        const fallback = FALLBACK_VIDEOS[Math.floor(Math.random() * FALLBACK_VIDEOS.length)];
        nextVideo = { ...fallback, id: `${fallback.id}_${Date.now()}` };
      }

      setYtPageToken(nextYtPageToken);
      const mixedWithFeedIds = nextVideo ? [{ ...nextVideo, feedId: Math.random().toString(36).substring(2, 9) }] : [];
      mixedWithFeedIds.forEach(video => seenFeedIds.current.add(video.id));

      if (isRefresh) {
        setVideos(mixedWithFeedIds);
        setHasMore(Boolean(nextVideo) || Boolean(nextYtPageToken));
      } else {
        setVideos(prev => {
          const newVideos = mixedWithFeedIds.filter(newVid => !prev.some(p => p.id === newVid.id));
          return [...prev, ...newVideos];
        });
        setHasMore(Boolean(nextVideo) || Boolean(nextYtPageToken));
      }
    } catch (err) {
      console.error("fetchBatch error:", err);
      setHasMore(false);
    } finally {
      setLoadingBatch(false);
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Watch Party Effects
  useEffect(() => {
    if (!activePartyId) return;

    const unsub = subscribeToWatchParty(activePartyId, (party) => {
      if (!party) {
        setActivePartyId(null);
        setPartyData(null);
        setIsPartyHost(false);
        return;
      }
      setPartyData(party);
      setIsPartyHost(party.hostId === currentUser?.id);

      // If not host and video changed, scroll to it
      if (party.hostId !== currentUser?.id) {
        const videoIndex = videos.findIndex(v => v.id === party.currentVideoId);
        if (videoIndex !== -1 && videoIndex !== currentVideoIndex) {
          const container = containerRef.current;
          if (container) {
            container.scrollTo({ 
              top: videoIndex * container.clientHeight, 
              behavior: 'smooth' 
            });
            setCurrentVideoIndex(videoIndex);
          }
        }
      }
    });

    return () => unsub();
  }, [activePartyId, videos, currentUser?.id]);

  // Sync state if host
  useEffect(() => {
    if (activePartyId && isPartyHost && videos[currentVideoIndex]) {
      updateWatchPartyState(activePartyId, {
        currentVideoId: videos[currentVideoIndex].id
      });
    }
  }, [currentVideoIndex, isPartyHost, activePartyId, videos]);

  const handleStartWatchParty = async () => {
    if (!currentUser) {
      setShowAuthModal(true);
      return;
    }
    const currentVideo = videos[currentVideoIndex];
    if (!currentVideo) return;
    
    const partyId = await createWatchParty(currentUser.id, currentVideo.id);
    if (partyId) {
      setActivePartyId(partyId);
      setIsPartyHost(true);
      // Update URL without refreshing
      const url = new URL(window.location.href);
      url.searchParams.set('partyId', partyId);
      window.history.pushState({}, '', url);
    }
  };

  const handleJoinParty = async (partyId: string) => {
    if (!currentUser) {
      setShowAuthModal(true);
      return;
    }
    await joinWatchParty(partyId, currentUser.id);
    setActivePartyId(partyId);
  };

  useEffect(() => {
    if (isLoading) return;
    seenFeedIds.current.clear();
    const loadFeed = async () => {
      if (videoId) {
        try {
          const docRef = doc(db, 'videos', videoId);
          const snap = await getDoc(docRef);
          if (snap.exists()) {
            const v = snap.data() as Video;
            const user = getCachedUserById(v.userId) || (await getUser(v.userId)) || ({} as User);
            const enriched = {
              ...v,
              videoUrl: v.videoData ? URL.createObjectURL(v.videoData) : v.videoUrl,
              user,
              feedId: `db_${v.id}`
            };
            seenFeedIds.current.add(`db_${v.id}`);
            setVideos([enriched]);
            setLoading(false);
            return;
          }
        } catch (err) {
          console.error("Error loading specific video:", err);
        }
      }
      setLoading(true);
      setVideos([]);
      setYtPageToken('');
      setHasMore(true);
      fetchBatch(true);
    };
    loadFeed();
  }, [currentUser?.id, isLoading, videoId, feedMode]);

  // Pull to refresh logic
  const [startY, setStartY] = useState(0);
  const [pulling, setPulling] = useState(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (containerRef.current?.scrollTop === 0) {
      setStartY(e.touches[0].clientY);
      setPulling(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const y = e.touches[0].clientY;
    if (startY - y > 12) advanceRequested.current = true;
    if (!pulling) return;
    if (y - startY > 120) {
      setRefreshing(true);
      fetchBatch(true);
      setPulling(false);
    }
  };

  const handleTouchEnd = () => setPulling(false);

  const handleFeedScroll = () => {
    const container = containerRef.current;
    if (!container) return;
    const movedDown = container.scrollTop > lastScrollTop.current + 8;
    lastScrollTop.current = container.scrollTop;
    
    if (movedDown && !currentUser) {
      guestSwipeCount.current += 1;
    }
    
    if (!movedDown || !hasMore || !advanceRequested.current) return;
    
    if (!currentUser && guestSwipeCount.current >= 10) {
      setShowAuthModal(true);
      return;
    }
    
    if (container.scrollTop + container.clientHeight >= container.scrollHeight - 160) {
      fetchBatch();
    }

    // Update current index for watch party sync
    const newIndex = Math.round(container.scrollTop / container.clientHeight);
    if (newIndex !== currentVideoIndex) {
      setCurrentVideoIndex(newIndex);
    }
  };

  const handleFeedWheel = (event: React.WheelEvent) => {
    if (event.deltaY > 0) advanceRequested.current = true;
  };

  // GalaxyTok V3 Intro Sequence Stage Machine
  type V3IntroStage =
    | 'palms_open'
    | 'palms_praying'
    | 'hands_pull_apart'
    | 'logo_to_bg_intro_text'
    | 'center_galaxytok'
    | 'v3_shake'
    | 'fade_out';

  const [v3Stage, setV3Stage] = useState<V3IntroStage>('palms_open');

  useEffect(() => {
    if (introPhase === 'done') return;
    if (videoId) {
      setIntroPhase('done');
      return;
    }

    setV3Stage('palms_open');
    const timers: Array<ReturnType<typeof setTimeout>> = [
      setTimeout(() => setV3Stage('palms_praying'), 1450),
      setTimeout(() => setV3Stage('hands_pull_apart'), 2900),
      setTimeout(() => setV3Stage('logo_to_bg_intro_text'), 4550),
      setTimeout(() => setV3Stage('center_galaxytok'), 5550),
      setTimeout(() => setV3Stage('v3_shake'), 6350),
      setTimeout(() => setV3Stage('fade_out'), 7300),
      setTimeout(() => setIntroPhase('done'), 7900),
    ];

    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, [introPhase, videoId, setIntroPhase]);

  const scrollUp = () => {
    if (containerRef.current) {
      containerRef.current.scrollBy({ top: -containerRef.current.clientHeight, behavior: 'smooth' });
    }
  };

  const scrollDown = () => {
    if (containerRef.current) {
      advanceRequested.current = true;
      containerRef.current.scrollBy({ top: containerRef.current.clientHeight, behavior: 'smooth' });
      fetchBatch();
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollUp();
      } else if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        advanceRequested.current = true;
        scrollDown();
        fetchBatch();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (serverCrashed) {
    return (
      <div className="h-full w-full bg-zinc-950 flex flex-col items-center justify-center p-8 text-center">
        <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center mb-6 animate-pulse">
          <AlertCircle size={40} className="text-red-500" />
        </div>
        <h1 className="text-3xl font-black text-white mb-4 uppercase tracking-tighter">Servers has crashed</h1>
        <p className="text-zinc-500 max-w-xs leading-relaxed">
          We are currently experiencing a critical server failure. Please wait shortly for a fix.
        </p>
        <button 
          onClick={() => window.location.reload()}
          className="mt-8 px-6 py-3 bg-zinc-800 text-white rounded-xl font-bold hover:bg-zinc-700 transition-colors"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  if (introPhase !== 'done') {
    const showHands = v3Stage === 'palms_open' || v3Stage === 'palms_praying' || v3Stage === 'hands_pull_apart';
    const showInfinity = v3Stage === 'hands_pull_apart' || v3Stage === 'logo_to_bg_intro_text';
    const infinityReceding = v3Stage === 'logo_to_bg_intro_text';
    const showBrandStage =
      v3Stage === 'logo_to_bg_intro_text' ||
      v3Stage === 'center_galaxytok' ||
      v3Stage === 'v3_shake' ||
      v3Stage === 'fade_out';
    const showIntroducingPrefix = v3Stage === 'logo_to_bg_intro_text';
    const showV3 = v3Stage === 'v3_shake' || v3Stage === 'fade_out';
    const dialogueText =
      v3Stage === 'palms_open'
        ? 'Our Site...'
        : v3Stage === 'palms_praying'
        ? 'It is now EXPANDING!!!'
        : showBrandStage
        ? "Now we're introducing GalaxyTok"
        : '';

    return (
      <motion.div
        initial={{ opacity: 1 }}
        animate={{ opacity: v3Stage === 'fade_out' ? 0 : 1 }}
        transition={{ duration: 0.58, ease: [0.16, 1, 0.3, 1] }}
        className="h-full w-full bg-[#05030b] flex flex-col items-center justify-center relative overflow-hidden select-none"
      >
        {/* Cosmic Nebula Glow */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(126, 34, 206, 0.24) 0%, rgba(49, 16, 94, 0.14) 40%, rgba(5, 3, 11, 0.98) 80%)',
          }}
        />
        <div className="absolute inset-0 pointer-events-none opacity-65">
          {Array.from({ length: 28 }).map((_, i) => (
            <span
              key={i}
              className="absolute rounded-full bg-white"
              style={{
                width: i % 4 === 0 ? '2.5px' : '1.5px',
                height: i % 4 === 0 ? '2.5px' : '1.5px',
                top: `${(i * 19 + 7) % 94}%`,
                left: `${(i * 29 + 11) % 94}%`,
                opacity: 0.25 + ((i % 5) * 0.14),
                boxShadow: i % 3 === 0 ? '0 0 8px rgba(192,132,252,0.85)' : undefined,
              }}
            />
          ))}
        </div>

        {/* Skip Intro Button */}
        <button
          type="button"
          onClick={() => setIntroPhase('done')}
          className="absolute top-5 right-5 z-40 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white/80 hover:text-white text-xs font-semibold backdrop-blur-md transition-colors cursor-pointer"
        >
          Skip Intro →
        </button>

        {/* CENTER STAGE: HANDS + INFINITY GALAXY + GALAXYTOK V3 */}
        <div className="relative z-20 flex items-center justify-center w-full max-w-4xl h-[360px] px-4">
          {/* Animated Galaxy Infinity Logo (reveals right as hands pull apart, then recedes to background) */}
          <AnimatePresence>
            {showInfinity && (
              <motion.div
                key="galaxy-infinity-logo"
                initial={{ scale: 0.35, opacity: 0 }}
                animate={
                  infinityReceding
                    ? { scale: 0.48, opacity: 0, z: -200, filter: 'blur(6px)' }
                    : { scale: 1, opacity: 1, z: 0, filter: 'blur(0px)' }
                }
                exit={{ scale: 0.42, opacity: 0 }}
                transition={{
                  duration: infinityReceding ? 0.85 : 0.65,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="relative flex items-center justify-center pointer-events-none"
              >
                <div className="absolute w-72 h-40 rounded-full bg-purple-600/25 blur-3xl pointer-events-none" />
                <svg
                  viewBox="0 0 360 180"
                  className="w-[300px] sm:w-[370px] h-auto drop-shadow-[0_0_28px_rgba(168,85,247,0.7)]"
                  fill="none"
                >
                  <defs>
                    {/* Animated galaxy texture for inside both infinity loops */}
                    <radialGradient id="galaxyCoreLeft" cx="45%" cy="48%" r="55%">
                      <stop offset="0%" stopColor="#f5d0fe" stopOpacity="0.95" />
                      <stop offset="28%" stopColor="#a855f7" stopOpacity="0.88" />
                      <stop offset="65%" stopColor="#4c1d95" stopOpacity="0.92" />
                      <stop offset="100%" stopColor="#090418" stopOpacity="0.98" />
                    </radialGradient>
                    <radialGradient id="galaxyCoreRight" cx="55%" cy="52%" r="55%">
                      <stop offset="0%" stopColor="#e879f9" stopOpacity="0.95" />
                      <stop offset="30%" stopColor="#9333ea" stopOpacity="0.88" />
                      <stop offset="68%" stopColor="#3b0764" stopOpacity="0.92" />
                      <stop offset="100%" stopColor="#090418" stopOpacity="0.98" />
                    </radialGradient>

                    {/* Animated gradient moving across the infinity lines */}
                    <linearGradient id="galaxyStrokeFlow" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#6b21a8" />
                      <stop offset="25%" stopColor="#c084fc" />
                      <stop offset="50%" stopColor="#f0abfc" />
                      <stop offset="75%" stopColor="#7e22ce" />
                      <stop offset="100%" stopColor="#38bdf8" />
                      <animate attributeName="x1" values="-100%;100%;-100%" dur="2.6s" repeatCount="indefinite" />
                      <animate attributeName="x2" values="0%;200%;0%" dur="2.6s" repeatCount="indefinite" />
                    </linearGradient>

                    <clipPath id="leftLoopClip">
                      <path d="M 180 90 C 145 26, 44 26, 44 90 C 44 154, 145 154, 180 90 Z" />
                    </clipPath>
                    <clipPath id="rightLoopClip">
                      <path d="M 180 90 C 215 26, 316 26, 316 90 C 316 154, 215 154, 180 90 Z" />
                    </clipPath>
                  </defs>

                  {/* Left Circle Galaxy Fill */}
                  <g clipPath="url(#leftLoopClip)">
                    <rect x="30" y="20" width="165" height="140" fill="url(#galaxyCoreLeft)" />
                    <g>
                      <ellipse cx="105" cy="90" rx="58" ry="26" transform="rotate(-22 105 90)" fill="#c084fc" opacity="0.28" />
                      <ellipse cx="105" cy="90" rx="42" ry="14" transform="rotate(18 105 90)" fill="#f472b6" opacity="0.24" />
                      <circle cx="80" cy="72" r="2.2" fill="#ffffff" />
                      <circle cx="122" cy="78" r="1.6" fill="#f5d0fe" />
                      <circle cx="94" cy="110" r="1.8" fill="#ffffff" />
                      <circle cx="136" cy="102" r="1.4" fill="#c084fc" />
                      <circle cx="68" cy="96" r="1.3" fill="#e9d5ff" />
                      <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from="0 105 90"
                        to="360 105 90"
                        dur="8s"
                        repeatCount="indefinite"
                      />
                    </g>
                  </g>

                  {/* Right Circle Galaxy Fill */}
                  <g clipPath="url(#rightLoopClip)">
                    <rect x="165" y="20" width="165" height="140" fill="url(#galaxyCoreRight)" />
                    <g>
                      <ellipse cx="255" cy="90" rx="58" ry="26" transform="rotate(22 255 90)" fill="#a855f7" opacity="0.32" />
                      <ellipse cx="255" cy="90" rx="42" ry="14" transform="rotate(-18 255 90)" fill="#38bdf8" opacity="0.22" />
                      <circle cx="232" cy="76" r="2.1" fill="#ffffff" />
                      <circle cx="278" cy="72" r="1.6" fill="#f5d0fe" />
                      <circle cx="264" cy="108" r="1.9" fill="#ffffff" />
                      <circle cx="222" cy="104" r="1.4" fill="#d8b4fe" />
                      <circle cx="290" cy="94" r="1.3" fill="#ffffff" />
                      <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from="360 255 90"
                        to="0 255 90"
                        dur="8s"
                        repeatCount="indefinite"
                      />
                    </g>
                  </g>

                  {/* Base Cosmic Infinity Stroke */}
                  <path
                    d="M 180 90 C 215 26, 316 26, 316 90 C 316 154, 215 154, 180 90 C 145 26, 44 26, 44 90 C 44 154, 145 154, 180 90 Z"
                    stroke="url(#galaxyStrokeFlow)"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Moving Galaxy Stream Across the Infinity Lines */}
                  <path
                    d="M 180 90 C 215 26, 316 26, 316 90 C 316 154, 215 154, 180 90 C 145 26, 44 26, 44 90 C 44 154, 145 154, 180 90 Z"
                    stroke="#fdf4ff"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray="65 210"
                    opacity="0.9"
                  >
                    <animate attributeName="stroke-dashoffset" from="550" to="0" dur="1.75s" repeatCount="indefinite" />
                  </path>
                </svg>
              </motion.div>
            )}
          </AnimatePresence>

          {/* BOTH HANDS: Open Palms Facing Screen -> Connect Like Praying -> Pull Quickly Apart */}
          {showHands && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              {/* LEFT HAND (Palm facing screen -> folds right to meet praying -> snaps far left) */}
              <motion.div
                initial={{ x: -115, scale: 0.9, opacity: 0, rotate: -6 }}
                animate={
                  v3Stage === 'palms_open'
                    ? { x: -88, scale: 1, scaleX: 1, opacity: 1, rotate: -4 }
                    : v3Stage === 'palms_praying'
                    ? { x: -18, scale: 1.03, scaleX: 0.42, opacity: 1, rotate: 2 }
                    : { x: -340, scale: 0.95, scaleX: 1, opacity: 0, rotate: -26 }
                }
                transition={{
                  duration: v3Stage === 'hands_pull_apart' ? 0.34 : 0.72,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="relative origin-right"
              >
                <svg
                  viewBox="0 0 140 190"
                  className="w-28 sm:w-36 h-auto drop-shadow-[0_0_24px_rgba(192,132,252,0.5)]"
                  fill="none"
                >
                  <defs>
                    <linearGradient id="handFillL" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#f5e6ff" />
                      <stop offset="55%" stopColor="#d8b4fe" />
                      <stop offset="100%" stopColor="#7e22ce" />
                    </linearGradient>
                  </defs>
                  {/* Open Left Palm Facing Screen (Thumb on outer-left, Fingers up) */}
                  <path
                    d="M42 162 L42 126 C31 118 22 103 16 88 C13 80 20 73 27 78 C32 82 37 91 42 98 L42 54 C42 46 53 46 53 54 L53 86 L56 32 C56 23 68 23 68 32 L68 83 L73 24 C73 15 86 15 86 24 L86 84 L92 36 C92 27 104 28 104 37 L101 102 C101 124 94 140 84 148 L84 162 Z"
                    fill="url(#handFillL)"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  {/* Palm Creases Showing Forward-Facing Palm */}
                  <path d="M52 112 C64 106 80 107 91 115" stroke="#581c87" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
                  <path d="M55 128 C68 122 81 124 89 131" stroke="#581c87" strokeWidth="1.8" strokeLinecap="round" opacity="0.4" />
                </svg>
              </motion.div>

              {/* Praying Seam Glow */}
              {v3Stage === 'palms_praying' && (
                <motion.div
                  initial={{ opacity: 0, scaleY: 0.3 }}
                  animate={{ opacity: 1, scaleY: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45 }}
                  className="absolute w-2 h-36 rounded-full bg-gradient-to-b from-transparent via-purple-300 to-transparent blur-[2px] shadow-[0_0_24px_#c084fc]"
                />
              )}

              {/* RIGHT HAND (Mirrored Palm facing screen -> folds left to meet praying -> snaps far right) */}
              <motion.div
                initial={{ x: 115, scale: 0.9, opacity: 0, rotate: 6 }}
                animate={
                  v3Stage === 'palms_open'
                    ? { x: 88, scale: 1, scaleX: 1, opacity: 1, rotate: 4 }
                    : v3Stage === 'palms_praying'
                    ? { x: 18, scale: 1.03, scaleX: 0.42, opacity: 1, rotate: -2 }
                    : { x: 340, scale: 0.95, scaleX: 1, opacity: 0, rotate: 26 }
                }
                transition={{
                  duration: v3Stage === 'hands_pull_apart' ? 0.34 : 0.72,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="relative origin-left"
              >
                <svg
                  viewBox="0 0 140 190"
                  className="w-28 sm:w-36 h-auto drop-shadow-[0_0_24px_rgba(192,132,252,0.5)] transform -scale-x-100"
                  fill="none"
                >
                  <defs>
                    <linearGradient id="handFillR" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#f5e6ff" />
                      <stop offset="55%" stopColor="#d8b4fe" />
                      <stop offset="100%" stopColor="#7e22ce" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M42 162 L42 126 C31 118 22 103 16 88 C13 80 20 73 27 78 C32 82 37 91 42 98 L42 54 C42 46 53 46 53 54 L53 86 L56 32 C56 23 68 23 68 32 L68 83 L73 24 C73 15 86 15 86 24 L86 84 L92 36 C92 27 104 28 104 37 L101 102 C101 124 94 140 84 148 L84 162 Z"
                    fill="url(#handFillR)"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  <path d="M52 112 C64 106 80 107 91 115" stroke="#581c87" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
                  <path d="M55 128 C68 122 81 124 89 131" stroke="#581c87" strokeWidth="1.8" strokeLinecap="round" opacity="0.4" />
                </svg>
              </motion.div>
            </div>
          )}

          {/* BRAND TEXT LOCKUP: "Now we're introducing GalaxyTok" -> centers "GalaxyTok" -> adds "V3" + Shakes */}
          <AnimatePresence>
            {showBrandStage && (
              <motion.div
                key="galaxytok-brand-stage"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className={`absolute inset-0 flex flex-col items-center justify-center text-center px-4 ${
                  v3Stage === 'v3_shake' || v3Stage === 'fade_out' ? 'animate-galaxy-v3-shake' : ''
                }`}
              >
                <motion.div
                  layout
                  className="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-2"
                >
                  <AnimatePresence mode="popLayout">
                    {showIntroducingPrefix && (
                      <motion.span
                        key="intro-prefix"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.38 } }}
                        className="font-display text-2xl sm:text-4xl font-semibold text-white/90 tracking-tight"
                      >
                        Now we&apos;re introducing
                      </motion.span>
                    )}
                  </AnimatePresence>

                  <motion.span
                    layout
                    transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                    className="font-display text-5xl sm:text-7xl font-black tracking-tight inline-flex items-baseline gap-2.5"
                  >
                    <span>
                      <span className="galaxy-text-sky">Galaxy</span>
                      <span className="text-white drop-shadow-[0_0_24px_rgba(255,255,255,0.35)]">Tok</span>
                    </span>
                    <AnimatePresence>
                      {showV3 && (
                        <motion.span
                          key="v3-badge"
                          initial={{ opacity: 0, scale: 0.4, x: -10 }}
                          animate={{ opacity: 1, scale: 1, x: 0 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 16 }}
                          className="text-3xl sm:text-5xl font-black bg-gradient-to-r from-fuchsia-400 via-purple-300 to-cyan-300 bg-clip-text text-transparent drop-shadow-[0_0_22px_rgba(192,132,252,0.8)]"
                        >
                          V3
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.span>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* BOTTOM DIALOGUE WITH WHITE LETTERS & ROLLING TEXT ANIMATION */}
        <div className="absolute bottom-10 sm:bottom-14 left-0 right-0 z-30 flex justify-center px-6 pointer-events-none">
          <AnimatePresence mode="wait">
            {(v3Stage === 'palms_open' || v3Stage === 'palms_praying') && (
              <motion.div
                key={v3Stage}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.25 }}
                className="text-center"
              >
                <p className="font-display text-2xl sm:text-4xl font-extrabold text-white tracking-wide drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)] overflow-hidden inline-flex flex-wrap justify-center">
                  {dialogueText.split('').map((ch, idx) => (
                    <motion.span
                      key={`${v3Stage}-${idx}`}
                      initial={{ y: '115%', opacity: 0, rotateX: 35 }}
                      animate={{ y: '0%', opacity: 1, rotateX: 0 }}
                      transition={{
                        duration: 0.42,
                        delay: idx * 0.028,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="inline-block whitespace-pre"
                    >
                      {ch}
                    </motion.span>
                  ))}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    );
  }

  if (feedMode === 'friends') {
    return <FriendsPage />;
  }

  const handlePostDeleted = (deletedId: string) => {
    setVideos(prev => prev.filter(v => v.id !== deletedId));
  };

  return (
    <div className="v3-ui-reveal relative h-full w-full flex flex-col items-center bg-black md:bg-zinc-950 overflow-hidden">
      {/* 24-Hour Stories Tray */}
      <div className="w-full max-w-[500px] shrink-0">
        <StoriesBar />
      </div>

      {feedMode === 'following' && (
        <div className="w-full max-w-[500px] px-4 py-2 flex items-center justify-between bg-zinc-950/90 border-b border-white/10 text-xs shrink-0">
          <span className="font-bold text-white flex items-center gap-1.5">
            <Users size={14} className="text-purple-400" />
            Following Feed
          </span>
          <span className="text-[11px] text-zinc-400">Videos from creators you follow only</span>
        </div>
      )}

      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1 }}
        ref={containerRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onScroll={handleFeedScroll}
        onWheel={handleFeedWheel}
        className="h-full w-full max-w-[500px] snap-y snap-mandatory overflow-y-scroll hide-scrollbar pb-16 md:pb-0 relative bg-black flex-1"
      >
        {refreshing && (
          <div className="absolute top-4 left-0 right-0 flex justify-center z-50">
            <div className="bg-white dark:bg-zinc-800 p-2 rounded-full shadow-lg text-pink-600 animate-spin">
              <Loader2 size={24} />
            </div>
          </div>
        )}
        {feedMode === 'following' && !loading && videos.length === 0 ? (
          <div className="h-full w-full flex flex-col items-center justify-center p-8 text-center text-white">
            <div className="w-16 h-16 rounded-2xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-400 mb-4">
              <Users size={30} />
            </div>
            {!currentUser ? (
              <>
                <h2 className="text-xl font-black mb-2">Sign in for Following</h2>
                <p className="text-sm text-zinc-400 mb-5 max-w-xs">
                  Log in to watch videos uploaded exclusively by the creators you follow.
                </p>
                <button
                  type="button"
                  onClick={() => setShowAuthModal(true)}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-white font-bold text-sm cursor-pointer"
                >
                  Log in
                </button>
              </>
            ) : (
              <>
                <h2 className="text-xl font-black mb-2">No Following Videos Yet</h2>
                <p className="text-sm text-zinc-400 mb-5 max-w-xs">
                  {(currentUser.following || []).length === 0
                    ? 'You are not following any creators yet. Follow people on Explore to see their videos here!'
                    : 'Creators you follow have not uploaded any videos yet.'}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/explore')}
                  className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <Compass size={16} />
                  <span>Explore Creators</span>
                </button>
              </>
            )}
          </div>
        ) : (
          videos.map((video) => (
            <VideoItem 
              key={video.feedId} 
              video={video} 
              onDelete={() => handlePostDeleted(video.id)}
              onSkip={scrollDown}
            />
          ))
        )}

        <div ref={endRef} className="h-0 w-full shrink-0 pointer-events-none opacity-0" />
      </motion.div>
      
      {/* Desktop Navigation Arrows */}
      {videos.length > 1 && (
        <div className="hidden md:flex absolute right-8 top-1/2 -translate-y-1/2 flex-col gap-4 z-40">
          <button 
            onClick={scrollUp}
            className="p-4 bg-white/10 dark:bg-zinc-800/80 hover:bg-pink-600 text-white rounded-full transition-all drop-shadow-2xl backdrop-blur-md border border-white/20 hover:scale-110 active:scale-95 group"
            title="Scroll Up"
          >
            <svg className="w-8 h-8 transition-transform group-hover:-translate-y-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 15l7-7 7 7" />
            </svg>
          </button>
          <button 
            onClick={scrollDown}
            className="p-4 bg-white/10 dark:bg-zinc-800/80 hover:bg-pink-600 text-white rounded-full transition-all drop-shadow-2xl backdrop-blur-md border border-white/20 hover:scale-110 active:scale-95 group"
            title="Scroll Down"
          >
            <svg className="w-8 h-8 transition-transform group-hover:translate-y-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}

export function FriendsPage() {
  const { currentUser, setShowAuthModal } = useAppStore();
  const navigate = useNavigate();
  const [friends, setFriends] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    const loadMutualFriends = async () => {
      if (!currentUser) {
        setFriends([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const allUsers = await getUsers();
        if (!active) return;
        const freshSelf = allUsers.find((u) => u.id === currentUser.id) || currentUser;
        const mutuals = allUsers.filter(
          (u) => u.id !== freshSelf.id && isFriend(freshSelf, u)
        );
        setFriends(mutuals);
      } catch (err) {
        console.error('Failed to load friends:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadMutualFriends();
    return () => {
      active = false;
    };
  }, [currentUser?.id, currentUser?.following?.length]);

  const filteredFriends = friends.filter((f) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      f.username.toLowerCase().includes(q) ||
      f.handle.toLowerCase().includes(q) ||
      (f.bio || '').toLowerCase().includes(q)
    );
  });

  if (!currentUser) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center p-8 text-center bg-zinc-50 dark:bg-zinc-950">
        <div className="w-16 h-16 rounded-2xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-500 mb-4">
          <UserCheck size={30} />
        </div>
        <h1 className="text-2xl font-black mb-2">Mutual Friends</h1>
        <p className="text-sm text-zinc-500 max-w-xs mb-5">
          Log in to view everyone you follow who follows you back.
        </p>
        <button
          type="button"
          onClick={() => setShowAuthModal(true)}
          className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-white font-bold text-sm cursor-pointer"
        >
          Log in
        </button>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-y-auto bg-zinc-50 dark:bg-zinc-950 p-4 sm:p-8 pb-24">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-2.5">
              <UserCheck size={26} className="text-purple-500" />
              <span>Friends</span>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-500 border border-purple-500/30">
                {friends.length}
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              People you follow who also follow you back.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search friends..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm outline-none focus:border-purple-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 size={28} className="animate-spin text-purple-500" />
          </div>
        ) : filteredFriends.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-10 text-center space-y-3">
            <Users size={36} className="mx-auto text-zinc-400" />
            <h2 className="text-lg font-bold">
              {friends.length === 0 ? 'No Mutual Friends Yet' : 'No Matching Friends'}
            </h2>
            <p className="text-sm text-zinc-500 max-w-md mx-auto">
              {friends.length === 0
                ? 'Follow people you know on Explore—when they follow you back, they show up right here!'
                : 'Try searching a different name or handle.'}
            </p>
            {friends.length === 0 && (
              <button
                type="button"
                onClick={() => navigate('/explore')}
                className="mt-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-white font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <Compass size={15} />
                <span>Find People on Explore</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filteredFriends.map((friend) => {
              const online = isUserOnline(friend) && friend.showActivityStatus !== false && !friend.isGhostMode;
              return (
                <div
                  key={friend.id}
                  className="p-4 rounded-2xl bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 flex items-center gap-3.5 shadow-sm hover:border-purple-500/40 transition-colors"
                >
                  <Link to={`/profile/${friend.handle}`} className="relative shrink-0">
                    <img
                      src={friend.avatarUrl || undefined}
                      alt={friend.username}
                      className="w-14 h-14 rounded-2xl object-cover bg-zinc-200 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                    />
                    {online && (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-900"
                        title="Online now"
                      />
                    )}
                  </Link>
                  <div className="flex-1 min-w-0">
                    <Link
                      to={`/profile/${friend.handle}`}
                      className="font-bold text-sm truncate flex items-center gap-1 hover:text-purple-500 transition-colors"
                    >
                      <span className="truncate">{friend.username}</span>
                      {friend.isVerified && <HolographicBadge />}
                      {friend.isCentralPro && <CentralProBadge />}
                    </Link>
                    <p className="text-xs text-zinc-500 truncate">@{friend.handle}</p>
                    <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                      {friend.bio || 'Mutual friend on GalaxyTok'}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate(`/messages/${friend.handle}`)}
                      className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-pink-600 text-white text-xs font-bold hover:opacity-95 transition-opacity cursor-pointer"
                    >
                      Message
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/profile/${friend.handle}`)}
                      className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Profile
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export const VideoItem: React.FC<{ 
  video: Video & { user: User; feedId?: string };
  onDelete?: (id: string) => void;
  onMinimize?: () => void;
  onSkip?: () => void;
}> = ({ video, onDelete, onMinimize, onSkip }) => {
  const { 
    currentUser, 
    setCurrentUser, 
    isGameActive,
    setMiniPlayerActive,
    setMiniPlayerUrl,
    setMiniPlayerTitle,
    setShowAuthModal
  } = useAppStore();
  const videoRef = useRef<HTMLVideoElement>(null);
  const ytPlayerRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [isLiked, setIsLiked] = useState((video.likes || []).includes(currentUser?.id || '') || false);
  const [likesCount, setLikesCount] = useState((video.likes || []).length);
  const [isFavorited, setIsFavorited] = useState((currentUser?.favorites || []).includes(video.id) || false);
  const [views, setViews] = useState(video.views || 0);
  const [hasViewed, setHasViewed] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showComments, setShowComments] = useState(false);
  const [showAIChat, setShowAIChat] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportMediaUrl, setReportMediaUrl] = useState('');
  const [reportMediaType, setReportMediaType] = useState<'image' | 'video' | undefined>(undefined);
  const [reportMediaUploading, setReportMediaUploading] = useState(false);
  const [reportMediaError, setReportMediaError] = useState<string | null>(null);
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [youtubeError, setYoutubeError] = useState<number | null>(null);
  const [videoError, setVideoError] = useState(false);
  const [hasActivated, setHasActivated] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [shareUsers, setShareUsers] = useState<User[]>([]);
  const [sharedTo, setSharedTo] = useState<string | null>(null);
  const [feedOutageNotice, setFeedOutageNotice] = useState<string | null>(null);
  const [likePos, setLikePos] = useState<{ x: number, y: number } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastTapRef = useRef<number>(0);
  const shouldPlayYoutube = useRef(false);

  const areFriends = isFriend(currentUser, video.user);
  const canDelete = !video.isYouTube && (currentUser?.id === video.userId || currentUser?.role === 'owner' || currentUser?.role === 'staff');
  const isImageMedia = video.mediaType === 'image';

  // Find track if any
  const track = video.musicId ? SONGS.find(s => s.id === video.musicId) : null;

  useEffect(() => {
    if (track && isActive && isPlaying) {
      if (!audioRef.current) {
        audioRef.current = new Audio(track.url);
        audioRef.current.loop = true;
      }
      audioRef.current.play().catch(() => {});
    } else if (audioRef.current) {
      audioRef.current.pause();
    }
  }, [isActive, isPlaying, track]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {}
      ytPlayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (youtubeError && onSkip) {
      const timer = setTimeout(() => {
        onSkip();
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [youtubeError, onSkip]);

  // Network/DNS Block Detector (e.g. School WiFi blocking YouTube)
  useEffect(() => {
    if (isActive && video.isYouTube && !isPlaying && !ytPlayerRef.current) {
      const checkTimer = setTimeout(() => {
        if (!isPlaying && !ytPlayerRef.current) {
          try { ytPlayerRef.current?.destroy?.(); } catch {}
          ytPlayerRef.current = null;
          setYoutubeError(999);
          if (onSkip) onSkip();
        }
      }, 3500);
      return () => clearTimeout(checkTimer);
    }
  }, [isActive, video.isYouTube, isPlaying, onSkip]);

  const handleDeletePost = async () => {
    if (!window.confirm("Are you sure you want to delete this post? This action cannot be undone.")) return;
    await deleteVideoFromDB(video.id);
    if (onDelete) onDelete(video.id);
  };

  useEffect(() => {
    if (video.isYouTube || !isActive) return;
    const unsub = subscribeToVideo(video.id, (updatedVideo) => {
      setViews(updatedVideo.views || 0);
      setLikesCount(updatedVideo.likes?.length || 0);
    });
    return () => unsub();
  }, [video.id, video.isYouTube, isActive]);

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting && !isGameActive) {
          shouldPlayYoutube.current = true;
          setHasActivated(true);
          if (video.isYouTube && ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
            try {
              ytPlayerRef.current.playVideo();
            } catch (err) {}
          } else if (videoRef.current && typeof videoRef.current.play === 'function') {
            videoRef.current.play().catch(() => {});
          }
          if (!video.isYouTube) setIsPlaying(true);
          setIsActive(true);
          
          if (!hasViewed) {
            setHasViewed(true);
            let localViewed: string[] = [];
            try { localViewed = JSON.parse(localStorage.getItem('viewedVideos') || '[]'); } catch (e) {}
            
            if (currentUser) {
              const userViewedKey = `viewedVideos_${currentUser.id}`;
              let userViewed: string[] = [];
              try { userViewed = JSON.parse(localStorage.getItem(userViewedKey) || '[]') as string[]; } catch {}
              if (!userViewed.includes(video.id)) localStorage.setItem(userViewedKey, JSON.stringify([...userViewed, video.id]));
              if (!video.isYouTube && !video.viewedBy?.includes(currentUser.id)) {
                ensureVideoInDB(video).then(() => {
                  incrementVideoView(video.id, currentUser.id);
                  setViews(v => v + 1);
                });
              }
            } else {
              if (!localViewed.includes(video.id)) {
                localStorage.setItem('viewedVideos', JSON.stringify([...localViewed, video.id]));
                if (!video.isYouTube) {
                  ensureVideoInDB(video).then(() => {
                    incrementVideoView(video.id, null);
                    setViews(v => v + 1);
                  });
                }
              }
            }
          }
        } else {
          shouldPlayYoutube.current = false;
          if (video.isYouTube && ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
            ytPlayerRef.current.pauseVideo();
          } else if (videoRef.current && typeof videoRef.current.pause === 'function') {
            videoRef.current.pause();
          }
          setIsPlaying(false);
          setIsActive(false);
        }
      });
    }, { threshold: 0.6 });
    
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [hasViewed, video.id, currentUser, video.isYouTube, isGameActive]);

  // Effect to pause/play when game state changes
  useEffect(() => {
    if (isGameActive) {
      shouldPlayYoutube.current = false;
      if (video.isYouTube && ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
        ytPlayerRef.current.pauseVideo();
      } else if (videoRef.current && typeof videoRef.current.pause === 'function') {
        videoRef.current.pause();
      }
      setIsPlaying(false);
    } else if (isActive) {
      shouldPlayYoutube.current = true;
      if (video.isYouTube && ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
        try { ytPlayerRef.current.playVideo(); } catch (err) {}
      } else if (videoRef.current && typeof videoRef.current.play === 'function') {
        videoRef.current.play().catch(() => {});
      }
      if (!video.isYouTube) setIsPlaying(true);
    }
  }, [isGameActive]);

  const handleYtReady = (e: YouTubeEvent) => {
    ytPlayerRef.current = e.target;
    if (shouldPlayYoutube.current && typeof e.target.playVideo === 'function') {
      try { e.target.playVideo(); } catch (err) {}
    }
  };

  const handleYtStateChange = (e: YouTubeEvent) => {
    setIsPlaying(e.data === 1);
    if (e.data === 0 && ytPlayerRef.current) {
      if (typeof ytPlayerRef.current.seekTo === 'function') {
        try { ytPlayerRef.current.seekTo(0); } catch (err) {}
      }
      if (typeof ytPlayerRef.current.playVideo === 'function') {
        try { ytPlayerRef.current.playVideo(); } catch (err) {}
      }
    }
  };

  const togglePlay = () => {
    if (youtubeError) {
      if (onSkip) onSkip();
      return;
    }
    if (video.isYouTube && ytPlayerRef.current) {
      if (typeof ytPlayerRef.current.unMute === 'function') ytPlayerRef.current.unMute();
      if (typeof ytPlayerRef.current.setVolume === 'function') ytPlayerRef.current.setVolume(100);
      if (isPlaying && typeof ytPlayerRef.current.pauseVideo === 'function') {
        try { ytPlayerRef.current.pauseVideo(); } catch (err) {}
      } else if (!isPlaying && typeof ytPlayerRef.current.playVideo === 'function') {
        try { ytPlayerRef.current.playVideo(); } catch (err) {}
      }
    } else if (videoRef.current) {
      if (isPlaying && typeof videoRef.current.pause === 'function') videoRef.current.pause();
      else if (!isPlaying && typeof videoRef.current.play === 'function') videoRef.current.play().catch(() => {});
    }
    setIsPlaying(!isPlaying);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is typing in an input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (isActive && e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, isPlaying, togglePlay]);

  const handleLike = async (e?: React.MouseEvent) => {
    if (!currentUser) return;
    if (isFirebasePartDisabledNow('video_comments_likes')) {
      setFeedOutageNotice(FIREBASE_OUTAGE_MESSAGE);
      setTimeout(() => setFeedOutageNotice(null), 5000);
      return;
    }
    
    // Particle effect trigger
    if (e) {
      setLikePos({ x: e.clientX, y: e.clientY });
    }

    const newStatus = !isLiked;
    setIsLiked(newStatus);
    setLikesCount(prev => newStatus ? prev + 1 : prev - 1);
    
    await ensureVideoInDB(video);
    await updateVideo(video.id, (v) => {
      const currentLikes = v.likes || [];
      let updatedLikes = [...currentLikes];
      if (newStatus) {
        if (!updatedLikes.includes(currentUser.id)) {
          updatedLikes.push(currentUser.id);
        }
      } else {
        updatedLikes = updatedLikes.filter(id => id !== currentUser.id);
      }
      return { ...v, likes: updatedLikes };
    });
  };

  const handleDoubleTap = (e: React.MouseEvent) => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      if (!isLiked) handleLike(e);
      else setLikePos({ x: e.clientX, y: e.clientY });
    }
    lastTapRef.current = now;
  };

  const handleFavorite = async () => {
    if (!currentUser) return;
    if (isFirebasePartDisabledNow('video_comments_likes')) {
      setFeedOutageNotice(FIREBASE_OUTAGE_MESSAGE);
      setTimeout(() => setFeedOutageNotice(null), 5000);
      return;
    }
    const newStatus = !isFavorited;
    setIsFavorited(newStatus);
    
    let newFavorites = currentUser.favorites || [];
    if (newStatus) {
      newFavorites = [...newFavorites, video.id];
    } else {
      newFavorites = newFavorites.filter(id => id !== video.id);
    }
    
    const updatedUser = { ...currentUser, favorites: newFavorites };
    setCurrentUser(updatedUser);
    
    try {
      await updateUser(currentUser.id, { favorites: newFavorites });
    } catch (err) {
      console.error("Error updating favorites:", err);
    }
    
    await ensureVideoInDB(video);
  };

  const handleShare = async () => {
    if (!currentUser) return;
    const users = await getUsers();
    setShareUsers(users.filter(user => user.id !== currentUser.id));
    setShowShare(true);
  };

  const sendVideo = async (recipient: User) => {
    if (!currentUser) return;
    if (isFirebasePartDisabledNow('chat')) {
      setReportMediaError(FIREBASE_OUTAGE_MESSAGE);
      return;
    }
    await addMessage({
      id: `msg_${Date.now()}`,
      fromUserId: currentUser.id,
      toUserId: recipient.id,
      content: `Shared a video with you: ${video.description}`,
      sharedVideoId: video.id,
      timestamp: Date.now()
    });
    await addNotifications([{
      id: `notif_${Date.now()}_${recipient.id}`,
      userId: recipient.id,
      type: 'message',
      fromUserId: currentUser.id,
      read: false,
      timestamp: Date.now()
    }]);
    setSharedTo(recipient.id);
    setTimeout(() => { setShowShare(false); setSharedTo(null); }, 1200);
  };

  const handleReportMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReportMediaError(null);
    setReportMediaUploading(true);
    try {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) {
        setReportMediaError('Please select an image or video file.');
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
        setReportMediaUrl(compressed);
        setReportMediaType('image');
      } else {
        if (file.size > 15 * 1024 * 1024) {
          setReportMediaError('Video must be 15MB or smaller.');
          return;
        }
        if (file.size <= 650_000) {
          const reader = new FileReader();
          const dataUrl = await new Promise<string>((resolve, reject) => {
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Failed to read video'));
            reader.readAsDataURL(file);
          });
          setReportMediaUrl(dataUrl);
          setReportMediaType('video');
        } else {
          const formData = new FormData();
          formData.append('file', file);
          formData.append('upload_preset', 'centraltok');
          const res = await fetch('https://api.cloudinary.com/v1_1/dzpocbcl/auto/upload', { method: 'POST', body: formData });
          if (res.ok) {
            const data = await res.json();
            if (data?.secure_url) {
              setReportMediaUrl(data.secure_url);
              setReportMediaType('video');
              return;
            }
          }
          setReportMediaError('Video too large to attach. Try a shorter clip or screenshot.');
        }
      }
    } catch {
      setReportMediaError('Could not process attachment. Try a smaller file.');
    } finally {
      setReportMediaUploading(false);
    }
  };

  const submitReport = async () => {
    if (!currentUser || !reportReason) return;
    if (isFirebasePartDisabledNow('support_reports')) {
      setReportMediaError(FIREBASE_OUTAGE_MESSAGE);
      return;
    }
    
    const { addReport: dbAddReport } = await import('../lib/db');
    await dbAddReport({
      videoId: video.id,
      reporterId: currentUser.id,
      reason: reportReason,
      status: 'pending',
      timestamp: Date.now(),
      category: 'video',
      ...(reportMediaUrl ? { mediaUrl: reportMediaUrl, mediaType: reportMediaType } : {})
    });
    
    setReportSubmitted(true);
    setTimeout(() => {
      setShowReport(false);
      setReportSubmitted(false);
      setReportReason('');
      setReportMediaUrl('');
      setReportMediaType(undefined);
      setReportMediaError(null);
    }, 2000);
  };

  const handleTimeUpdate = () => {
    if (videoRef.current && !video.isYouTube) {
      setProgress((videoRef.current.currentTime / videoRef.current.duration) * 100);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    if (videoRef.current && !video.isYouTube) {
      videoRef.current.currentTime = (val / 100) * videoRef.current.duration;
      setProgress(val);
    }
  };

  const opts: YouTubeProps['opts'] = React.useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? window.location.origin
        : undefined;
    return {
      height: '100%',
      width: '100%',
      host: 'https://www.youtube.com',
      playerVars: {
        autoplay: 1,
        enablejsapi: 1,
        ...(origin ? { origin } : {}),
        mute: 0,
        controls: 0,
        rel: 0,
        showinfo: 0,
        modestbranding: 1,
        fs: 0,
        disablekb: 1,
        playsinline: 1,
        iv_load_policy: 3
      },
    };
  }, []);

  return (
    <div 
      ref={containerRef} 
      className="w-full h-full snap-start relative bg-black flex items-center justify-center group overflow-hidden"
    >
      {(() => {
        const getThemeFrameClass = (style?: string) => {
          switch (style) {
            case 'gold':
              return 'border-4 border-yellow-400 shadow-[0_0_30px_rgba(250,204,21,0.6)] rounded-[2.5rem] overflow-hidden';
            case 'emerald':
              return 'border-4 border-emerald-400 shadow-[0_0_30px_rgba(52,211,153,0.6)] rounded-[2.5rem] overflow-hidden';
            case 'purple':
              return 'border-4 border-purple-500 shadow-[0_0_30px_rgba(168,85,247,0.6)] rounded-[2.5rem] overflow-hidden';
            case 'sunset':
              return 'border-4 border-pink-500 shadow-[0_0_30px_rgba(236,72,153,0.6)] rounded-[2.5rem] overflow-hidden';
            case 'cyber':
            default:
              return 'border-4 border-cyan-400 shadow-[0_0_30px_rgba(0,242,254,0.6)] rounded-[2.5rem] overflow-hidden';
          }
        };
        return (
          <AmbientGlow 
            src={video.isYouTube ? `https://img.youtube.com/vi/${video.youtubeId}/hqdefault.jpg` : (video.videoUrl || video.thumbnailUrl)} 
            type={isImageMedia ? 'image' : 'video'}
          >
            <div className={`relative w-full h-full max-w-[450px] aspect-[9/16] bg-black shadow-2xl flex items-center justify-center m-2 ${getThemeFrameClass(video.user?.themeStyle)}`}>
          {/* Main Media Content */}
          <div 
            className="relative w-full h-full cursor-pointer group/vid" 
            onClick={togglePlay}
            onMouseDown={handleDoubleTap}
          >
            {video.isYouTube ? (
              <>
                <div className={`absolute inset-0 z-0 pointer-events-none overflow-hidden flex items-center justify-center select-none bg-black ${youtubeError ? 'invisible' : 'visible'}`}>
                  <div className="w-[124%] h-[124%] scale-105 relative flex items-center justify-center pointer-events-none">
                    {hasActivated && !youtubeError && (video.youtubeId || video.videoId) ? (
                      <YouTube 
                        videoId={video.youtubeId || video.videoId || ''} 
                        opts={opts} 
                        onReady={handleYtReady}
                        onStateChange={handleYtStateChange}
                        onError={(event) => {
                          try { ytPlayerRef.current?.destroy?.(); } catch {}
                          ytPlayerRef.current = null;
                          setYoutubeError(event.data);
                          if (onSkip) {
                            setTimeout(() => onSkip(), 800);
                          }
                        }} 
                        className="w-full h-full"
                        iframeClassName="w-full h-full object-cover pointer-events-none" 
                      />
                    ) : null}
                  </div>
                  <div className="absolute bottom-0 right-0 w-44 h-24 bg-gradient-to-t from-black via-black/80 to-transparent pointer-events-none z-[5]" />
                  <div className="absolute top-0 right-0 w-44 h-24 bg-gradient-to-b from-black via-black/80 to-transparent pointer-events-none z-[5]" />
                  <div className="absolute top-0 left-0 w-full h-16 bg-gradient-to-b from-black/80 to-transparent pointer-events-none z-[5]" />
                </div>

                {youtubeError && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-zinc-950/95 p-6 text-center text-white select-none">
                    <img 
                      src={`https://img.youtube.com/vi/${video.youtubeId || video.videoId || ''}/hqdefault.jpg`} 
                      alt="Video preview" 
                      className="absolute inset-0 h-full w-full object-cover opacity-20 blur-sm pointer-events-none" 
                    />
                    <div className="relative z-10 max-w-xs flex flex-col items-center">
                      <div className="w-12 h-12 rounded-full bg-zinc-800/90 flex items-center justify-center mb-2 shadow-lg">
                        <AlertCircle size={22} className="text-yellow-400" />
                      </div>
                      <p className="font-bold text-sm">
                        {youtubeError === 999 ? 'YouTube Blocked on Network' : 'Embedding Restricted by Creator'}
                      </p>
                      <p className="text-xs text-zinc-400 mt-1">
                        {youtubeError === 999 ? 'Network/School filter detected. Auto-playing GalaxyTok clips...' : 'This video is restricted to YouTube by its owner. Skipping...'}
                      </p>
                      
                      <div className="mt-4 flex flex-col gap-2 w-full">
                        {onSkip && (
                          <button 
                            onClick={(e) => { e.stopPropagation(); onSkip(); }} 
                            className="w-full rounded-xl bg-pink-600 hover:bg-pink-700 px-4 py-2.5 text-xs font-bold text-white shadow-lg active:scale-95 transition-transform"
                          >
                            Skip to Next Video →
                          </button>
                        )}
                        <a 
                          href={`https://www.youtube.com/watch?v=${video.youtubeId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="w-full rounded-xl bg-zinc-800 hover:bg-zinc-700 px-4 py-2.5 text-xs font-bold text-zinc-200 shadow-md active:scale-95 transition-transform"
                        >
                          Watch on YouTube
                        </a>
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : isImageMedia ? (
              <div className="w-full h-full bg-black flex items-center justify-center relative select-none">
                {video.videoUrl ? (
                  <img 
                    src={video.videoUrl} 
                    alt={video.description} 
                    className={`max-w-full max-h-full object-contain ${video.filter || ''}`} 
                  />
                ) : null}
                <div className="absolute top-4 left-4 bg-black/60 backdrop-blur-sm text-white px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 z-20">
                  <ImageIcon size={14} /> Photo
                </div>
              </div>
            ) : video.videoUrl && !videoError ? (
              <video 
                ref={videoRef}
                src={video.videoUrl}
                className={`w-full h-full object-contain bg-black ${video.filter || ''}`}
                loop
                playsInline
                onTimeUpdate={handleTimeUpdate}
                onError={() => {
                  if (video.videoUrl) failedMediaUrls.add(video.videoUrl);
                  setVideoError(true);
                  if (onSkip) {
                    setTimeout(() => onSkip(), 900);
                  }
                }}
              />
            ) : videoError ? (
              <div className="w-full h-full bg-zinc-950 flex flex-col items-center justify-center gap-3 p-6 text-center text-white select-none">
                <div className="w-12 h-12 rounded-full bg-zinc-800/90 flex items-center justify-center">
                  <AlertCircle size={22} className="text-zinc-400" />
                </div>
                <p className="font-bold text-sm">Video Unavailable</p>
                <p className="text-xs text-zinc-400 max-w-xs">
                  This clip could not be loaded. Skipping to the next video...
                </p>
                {onSkip && (
                  <button
                    onClick={(e) => { e.stopPropagation(); onSkip(); }}
                    className="mt-2 rounded-xl bg-pink-600 hover:bg-pink-700 px-4 py-2 text-xs font-bold text-white shadow-lg"
                  >
                    Skip to Next Video →
                  </button>
                )}
              </div>
            ) : (
              <div className="w-full h-full bg-zinc-900 flex items-center justify-center">
                <Loader2 size={32} className="text-pink-600 animate-spin" />
              </div>
            )}

            {/* Text Overlays */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              {video.textOverlays?.map((overlay) => (
                <motion.div
                  key={overlay.id}
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ 
                    opacity: 1, 
                    scale: 1,
                    y: overlay.animation === 'float' ? [0, -10, 0] : 0,
                    x: overlay.animation === 'glitch' ? [0, -2, 2, -2, 2, 0] : 0
                  }}
                  transition={{ 
                    duration: overlay.animation === 'float' ? 2 : 0.3,
                    repeat: overlay.animation === 'float' || overlay.animation === 'glitch' ? Infinity : 0,
                    ease: "easeInOut"
                  }}
                  className="absolute"
                  style={{ 
                    left: `${overlay.x}%`, 
                    top: `${overlay.y}%`, 
                    color: overlay.color,
                    fontSize: `${overlay.fontSize}px`,
                    fontWeight: '900',
                    textShadow: '0 2px 10px rgba(0,0,0,0.5)',
                    transform: 'translate(-50%, -50%)',
                  }}
                >
                  {overlay.text}
                </motion.div>
              ))}
            </div>
            
            {/* Play Overlay */}
            {!isPlaying && !isImageMedia && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                <div className="bg-black/50 p-4 rounded-full text-white backdrop-blur-md">
                  <svg className="w-12 h-12" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                </div>
              </div>
            )}
          </div>

          {/* Particle System */}
          {likePos && (
            <LikeParticles 
              x={likePos.x} 
              y={likePos.y} 
              onComplete={() => setLikePos(null)} 
            />
          )}

          {/* Right Action Bar (TikTok Authentic Stack) */}
          <div className="absolute right-3 bottom-24 md:bottom-20 flex flex-col items-center gap-4 z-20 transition-opacity">
            {/* Creator Profile Picture + Follow Red Badge */}
            <div className="relative mb-1 group/user">
              <ProfileHoverCard user={video.user} />
              <Link to={`/profile/${video.user?.handle || ''}`}>
                {video.user?.avatarUrl ? (
                  <img src={video.user.avatarUrl} alt="Avatar" className="w-12 h-12 rounded-full border-2 border-white bg-zinc-800 object-cover shadow-[0_0_15px_rgba(255,255,255,0.3)] transform transition-transform group-hover/user:scale-110" />
                ) : (
                  <div className="w-12 h-12 rounded-full border-2 border-white bg-zinc-800 flex items-center justify-center">
                    <UserIcon size={24} className="text-zinc-500" />
                  </div>
                )}
              </Link>
              {currentUser?.id !== video.user?.id && (
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    if (!currentUser) setShowAuthModal(true);
                  }}
                  className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-[#FE2C55] hover:bg-[#e0264a] text-white rounded-full w-5 h-5 flex items-center justify-center text-sm font-black shadow-lg transform transition-transform hover:scale-125"
                  title="Follow"
                >
                  +
                </button>
              )}
            </div>
            
            {/* Heart / Like Button (TikTok Red #FE2C55) */}
            <button className="flex flex-col items-center gap-1 group" onClick={(e) => handleLike(e)}>
              <div className={`p-3 rounded-full backdrop-blur-md border border-white/10 transition-all duration-300 ${isLiked ? 'bg-[#FE2C55]/20 text-[#FE2C55] border-[#FE2C55]/40 scale-110' : 'bg-white/10 text-white hover:bg-white/20'}`}>
                <Heart size={26} className={isLiked ? 'fill-current drop-shadow-[0_0_10px_rgba(254,44,85,0.8)]' : ''} />
              </div>
              <span className="text-xs font-black text-white drop-shadow-md">
                {likesCount > 1000 ? `${(likesCount / 1000).toFixed(1)}k` : likesCount}
              </span>
            </button>
            
            {/* Comment Bubble */}
            <button className="flex flex-col items-center gap-1 group" onClick={() => setShowComments(true)}>
              <div className="p-3 rounded-full bg-white/10 backdrop-blur-md border border-white/10 text-white hover:bg-white/20 transition-all">
                <MessageCircle size={26} className="fill-current" />
              </div>
              <span className="text-xs font-black text-white drop-shadow-md">{video.comments?.length || 0}</span>
            </button>
            
            {/* Ask AI Button */}
            <button 
              className="flex flex-col items-center gap-1 group" 
              onClick={() => setShowAIChat(true)}
            >
              <div className="px-2.5 py-1.5 rounded-2xl bg-white/20 hover:bg-white/30 backdrop-blur-xl border border-white/30 text-white shadow-[0_4px_16px_rgba(0,0,0,0.3)] flex items-center gap-1 transition-all group-hover:scale-105 active:scale-95 group-hover:border-cyan-400/60">
                <Sparkles size={14} className="text-cyan-300 animate-pulse fill-cyan-300" />
                <span className="text-[10px] font-black tracking-wider text-white">AI</span>
              </div>
              <span className="text-[10px] font-bold text-zinc-200 drop-shadow">Ask AI</span>
            </button>
            
            {/* Save / Favorite */}
            <button className="flex flex-col items-center gap-1 group" onClick={handleFavorite}>
              <div className={`p-3 rounded-full backdrop-blur-md border border-white/10 transition-all duration-300 ${isFavorited ? 'bg-amber-500/20 text-yellow-400 border-yellow-500/30' : 'bg-white/10 text-white hover:bg-white/20'}`}>
                <Bookmark size={26} className={isFavorited ? 'fill-current drop-shadow-[0_0_8px_rgba(245,158,11,0.6)]' : ''} />
              </div>
              <span className="text-xs font-bold text-white drop-shadow-md">Save</span>
            </button>

            {/* Share */}
            <button className="flex flex-col items-center gap-1 group" onClick={handleShare}>
              <div className="p-3 rounded-full bg-white/10 backdrop-blur-md border border-white/10 text-white hover:bg-white/20 transition-all">
                <Share2 size={26} className="fill-current" />
              </div>
              <span className="text-xs font-bold text-white drop-shadow-md">Share</span>
            </button>

            {/* Minimize */}
            <button 
              className="flex flex-col items-center gap-1 group" 
              onClick={() => {
                const url = video.isYouTube ? `https://www.youtube.com/watch?v=${video.videoId}` : (video.videoUrl || '');
                setMiniPlayerUrl(url);
                setMiniPlayerTitle(video.description || video.title || 'Video');
                setMiniPlayerActive(true);
                if (onMinimize) onMinimize();
              }}
            >
              <div className="p-2.5 rounded-full bg-white/10 backdrop-blur-md border border-white/10 text-white hover:bg-white/20 transition-all">
                <Maximize2 size={22} className="fill-current" />
              </div>
              <span className="text-[10px] font-bold text-white drop-shadow-md">Mini</span>
            </button>

            {canDelete && (
              <button 
                className="flex flex-col items-center gap-1 group" 
                onClick={handleDeletePost}
              >
                <div className="p-2.5 rounded-full bg-white/10 backdrop-blur-md border border-white/10 text-zinc-300 hover:bg-red-600/20 hover:text-red-500 transition-all">
                  <Trash2 size={20} />
                </div>
                <span className="text-[10px] font-bold text-white drop-shadow-md">Delete</span>
              </button>
            )}

            {currentUser && (
              <button className="flex flex-col items-center gap-1 group" onClick={() => setShowReport(true)}>
                <div className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-red-400 transition-colors">
                  <Flag size={16} />
                </div>
                <span className="text-[9px] font-bold text-zinc-400">Report</span>
              </button>
            )}

            {/* Spinning Vinyl Record Disc with Floating Musical Notes */}
            <div className="relative mt-2 group/disc flex items-center justify-center">
              <div className="absolute -top-3 -left-2 pointer-events-none text-cyan-300 font-bold text-xs animate-float-note-1 select-none">
                ♪
              </div>
              <div className="absolute -top-4 right-0 pointer-events-none text-[#FE2C55] font-bold text-sm animate-float-note-2 select-none">
                ♫
              </div>
              <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-zinc-950 via-zinc-900 to-zinc-950 p-[5px] border-2 border-zinc-700/80 shadow-[0_4px_15px_rgba(0,0,0,0.6)] flex items-center justify-center animate-[spin_4s_linear_infinite] group-hover/disc:scale-110 transition-transform">
                <div className="w-full h-full rounded-full border border-dashed border-zinc-600/60 p-[3px] flex items-center justify-center bg-black">
                  <img 
                    src={video.user?.avatarUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'} 
                    alt="Music" 
                    className="w-full h-full rounded-full object-cover" 
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Info Section (TikTok Layout) */}
          <div className="absolute bottom-0 left-0 right-16 p-5 pt-20 bg-gradient-to-t from-black/95 via-black/50 to-transparent text-white pb-20 md:pb-6 pointer-events-none z-10">
            <div className="flex items-center gap-2 flex-wrap">
              <Link to={`/profile/${video.user?.handle}`} className="font-black text-lg pointer-events-auto hover:underline flex items-center gap-1.5 group/author">
                @{video.user?.handle || 'unknown'}
                <div className="flex gap-1">
                  {video.user?.isVerified && <HolographicBadge type="verified" />}
                  {video.user?.role === 'staff' && <HolographicBadge type="staff" />}
                  {video.user?.role === 'owner' && <HolographicBadge type="owner" />}
                </div>
              </Link>
              {areFriends && (
                <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 rounded-full text-[10px] font-bold flex items-center gap-1 backdrop-blur-sm">
                  <Users size={10} /> Friends
                </span>
              )}
              {video.visibility === 'friends' && (
                <span className="px-2 py-0.5 bg-zinc-800/90 text-zinc-300 rounded-full text-[10px] font-semibold flex items-center gap-1">
                  <Users size={10} /> Friends only
                </span>
              )}
            </div>
            
            <p className="text-sm mt-1.5 mb-2.5 line-clamp-2 leading-relaxed opacity-95 drop-shadow">
              {video.description?.replace(/#shorts?\b/gi, '').replace(/#youtubeshorts?\b/gi, '').replace(/#youtube\b/gi, '').trim()}
            </p>
            
            <div className="flex items-center gap-3 text-xs font-bold">
              {/* Scrolling Music Ticker */}
              <div className="flex items-center gap-2 bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10 group/music cursor-pointer pointer-events-auto max-w-[220px] overflow-hidden">
                <Music size={13} className="animate-[spin_4s_linear_infinite] text-[#25F4EE] shrink-0" />
                <div className="overflow-hidden relative w-full">
                  <span className="inline-block animate-marquee whitespace-nowrap text-xs text-zinc-200">
                    {track ? `${track.name} - ${track.artist}` : `original sound - @${video.user?.handle || 'creator'}`} • GalaxyTok
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 bg-black/40 px-2.5 py-1.5 rounded-full border border-white/5 text-zinc-300 text-xs">
                <Eye size={14} className="text-zinc-400" />
                <span>{views.toLocaleString()}</span>
              </div>
            </div>
          </div>

          {/* Interactive Glowing Progress Bar */}
          <div className="absolute bottom-12 md:bottom-0 left-0 right-0 h-1.5 z-30 group/progress">
            <div className="w-full h-full bg-white/10 relative overflow-hidden group-hover/progress:h-2.5 transition-all cursor-pointer pointer-events-auto">
              <motion.div 
                className="h-full bg-gradient-to-r from-pink-500 via-purple-500 to-indigo-500 relative shadow-[0_0_12px_rgba(236,72,153,0.8)]"
                style={{ width: `${progress}%` }}
              >
                <div className="absolute right-0 top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full opacity-0 group-hover/progress:opacity-100 transition-opacity shadow-[0_0_10px_rgba(255,255,255,0.8)]" />
              </motion.div>
              <input 
                type="range"
                min="0"
                max="100"
                step="0.1"
                value={progress || 0}
                onChange={handleSeek}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                onClick={e => e.stopPropagation()}
              />
            </div>
          </div>
        </div>
      </AmbientGlow>);
      })()}
      
      {feedOutageNotice && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 w-[90%] max-w-md px-4 py-2.5 rounded-xl bg-red-600/95 text-white text-xs font-bold text-center shadow-xl border border-red-400 pointer-events-auto">
          {feedOutageNotice}
        </div>
      )}

      {showComments && (
        <>
          <div className="absolute inset-0 bg-black/50 z-30 pointer-events-auto" onClick={() => setShowComments(false)} />
          <Comments video={video} onClose={() => setShowComments(false)} />
        </>
      )}

      {showAIChat && (
        <AIChatPanel 
          isOpen={showAIChat} 
          onClose={() => setShowAIChat(false)} 
          videoContext={{
            title: video.description || 'Short Video',
            creator: video.user?.username || video.user?.handle || 'creator',
            isVerified: video.user?.isVerified,
            tags: video.tags || [],
            url: video.videoUrl,
            isYouTube: video.isYouTube,
            youtubeId: video.youtubeId,
            mediaType: video.mediaType
          }}
        />
      )}

      {showReport && (
        <div className="absolute inset-0 bg-black/80 z-50 flex items-center justify-center p-4 pointer-events-auto">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h3 className="text-xl font-bold mb-4 dark:text-white">Report Video</h3>
            {reportSubmitted ? (
              <div className="text-center py-8 text-green-600 font-medium">
                Thank you. Your report has been submitted for review.
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-zinc-600 dark:text-zinc-400">Please select a reason for reporting this video.</p>
                <select 
                  className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-transparent dark:text-white"
                  value={reportReason}
                  onChange={e => setReportReason(e.target.value)}
                >
                  <option value="" disabled>Select a reason...</option>
                  <option value="Spam or misleading">Spam or misleading</option>
                  <option value="Inappropriate content">Inappropriate content</option>
                  <option value="Harassment or bullying">Harassment or bullying</option>
                  <option value="Harmful or dangerous acts">Harmful or dangerous acts</option>
                  <option value="Copyright violation">Copyright violation</option>
                </select>
                <div>
                  <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-1.5">
                    Attach Screenshot or Video (Optional)
                  </label>
                  <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-pink-500 cursor-pointer text-xs font-semibold text-zinc-600 dark:text-zinc-300 transition-colors">
                    <span>{reportMediaUploading ? 'Processing attachment...' : reportMediaUrl ? 'Replace Image / Video' : 'Upload Image or Video'}</span>
                    <input type="file" accept="image/*,video/*" onChange={handleReportMediaUpload} className="hidden" disabled={reportMediaUploading} />
                  </label>
                  {reportMediaError && <p className="text-xs text-red-500 mt-1">{reportMediaError}</p>}
                  {reportMediaUrl && (
                    <div className="mt-2 relative rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-black">
                      {reportMediaType === 'video' ? (
                        <video src={reportMediaUrl} controls playsInline className="w-full max-h-40 object-contain" />
                      ) : (
                        <img src={reportMediaUrl} alt="Report proof" className="w-full max-h-40 object-contain" />
                      )}
                      <button
                        type="button"
                        onClick={() => { setReportMediaUrl(''); setReportMediaType(undefined); }}
                        className="mt-1 w-full py-1 bg-red-600/90 text-white text-[10px] font-bold uppercase tracking-wider"
                      >
                        Remove Attachment
                      </button>
                    </div>
                  )}
                </div>
                <div className="flex gap-2 mt-6">
                  <button onClick={() => setShowReport(false)} className="flex-1 py-3 rounded-xl font-semibold bg-zinc-100 dark:bg-zinc-800 dark:text-white">Cancel</button>
                  <button 
                    onClick={submitReport} 
                    disabled={!reportReason || reportMediaUploading}
                    className="flex-1 py-3 rounded-xl font-semibold bg-pink-600 text-white disabled:opacity-50"
                  >
                    Submit Report
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {showShare && (
        <div className="absolute inset-0 bg-black/80 z-50 flex items-center justify-center p-4 pointer-events-auto">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <h3 className="text-xl font-bold mb-4">Send video</h3>
            {isFirebasePartDisabledNow('chat') ? (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-500 text-xs font-bold">
                {FIREBASE_OUTAGE_MESSAGE}
              </div>
            ) : sharedTo ? <p className="text-green-500 text-center py-6">Video sent!</p> : (
              <div className="max-h-64 overflow-y-auto space-y-2">
                {shareUsers.map(user => (
                  <button key={user.id} onClick={() => sendVideo(user)} className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left">
                    <img src={user.avatarUrl || undefined} alt="" className="w-10 h-10 rounded-full bg-zinc-200 dark:bg-zinc-800 object-cover" />
                    <span className="font-semibold">{user.username}</span>
                  </button>
                ))}
                {shareUsers.length === 0 && <p className="text-zinc-500 text-center py-6">No other users yet.</p>}
              </div>
            )}
            <button onClick={() => setShowShare(false)} className="w-full mt-4 py-2 rounded-xl bg-zinc-200 dark:bg-zinc-800">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
