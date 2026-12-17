/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { ExternalLink, Copy, Check } from 'lucide-react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AppProvider, useAppStore } from './store';
import { Layout, TeacherBypassToolsPage } from './components/Layout';
import { Home, FriendsPage } from './pages/Home';
import { Explore } from './pages/Explore';
import { Upload } from './pages/Upload';
import { Profile } from './pages/Profile';
import { Inbox } from './pages/Inbox';
import { Chat } from './pages/Chat';
import { BanScreen } from './components/BanScreen';
import { InterestsModal } from './components/InterestsModal';
import { MiniPlayer } from './components/MiniPlayer';
import { GlobalStoryViewer } from './components/StoriesBar';
import { CallOverlay } from './components/CallOverlay';
import { Admin } from './pages/Admin';
import { GamesApps, AppsPage, DMCAPage } from './pages/GamesApps';

import { BookmarkBanner } from './components/BookmarkBanner';

function useIframeCheck() {
  const [isBlocked, setIsBlocked] = useState(false);

  useEffect(() => {
    try {
      const hostname = window.location.hostname || '';
      const href = window.location.href || '';
      const isTargetDomain =
        hostname.includes('thegoogleclassroom.github.io') ||
        href.includes('thegoogleclassroom.github.io');

      let inIframe = false;
      try {
        inIframe = window.self !== window.top;
      } catch {
        inIframe = true;
      }

      // Allow preview testing via ?test_iframe_only=true
      if (href.includes('test_iframe_only=true') || window.location.search.includes('test_iframe_only')) {
        setIsBlocked(true);
        return;
      }

      // If running on thegoogleclassroom.github.io and NOT in iframe, block direct access and send users to pages.dev
      if (isTargetDomain && !inIframe) {
        setIsBlocked(true);
      } else {
        setIsBlocked(false);
      }
    } catch {
      setIsBlocked(false);
    }
  }, []);

  return isBlocked;
}

function IframeOnlyNoticeScreen() {
  const [copied, setCopied] = useState(false);
  const targetUrl = 'https://windows11-unblocked.pages.dev/#/';

  const handleCopy = () => {
    try {
      navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  return (
    <div className="fixed inset-0 z-[999999] bg-zinc-950 text-white flex flex-col select-none overflow-y-auto">
      <BookmarkBanner forceVisible />

      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-[#110c1e]/95 border border-violet-500/30 rounded-3xl p-8 shadow-2xl shadow-purple-900/30 backdrop-blur-2xl flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-violet-600 via-fuchsia-500 to-cyan-400 flex items-center justify-center text-white shadow-lg shadow-violet-600/35 mb-6">
            <svg viewBox="0 0 64 36" className="w-11 h-7" fill="none">
              <path
                d="M 32 18 C 38 6, 56 6, 56 18 C 56 30, 38 30, 32 18 C 26 6, 8 6, 8 18 C 8 30, 26 30, 32 18 Z"
                stroke="#ffffff"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <span className="px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-widest bg-violet-500/15 text-violet-300 border border-violet-500/30 mb-3">
            Iframe Required
          </span>

          <h1 className="text-2xl font-black tracking-tight mb-2 font-display">
            Site Only Available in Iframe
          </h1>

          <p className="text-zinc-400 text-sm leading-relaxed mb-6">
            This GitHub link cannot be opened directly—it can only appear when embedded inside an iframe. We&apos;ve moved back to our official GalaxyTok V3 domain!
          </p>

          <div className="w-full bg-black/50 border border-violet-500/20 rounded-2xl p-4 mb-6 text-left">
            <p className="text-xs text-zinc-400 mb-1 font-medium">To access GalaxyTok V3 and all features, visit:</p>
            <a
              href={targetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-fuchsia-400 hover:text-fuchsia-300 text-sm font-mono break-all hover:underline"
            >
              {targetUrl}
            </a>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full">
            <a
              href={targetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 bg-gradient-to-r from-violet-600 via-fuchsia-500 to-cyan-500 hover:brightness-110 text-white font-bold py-3.5 px-5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-violet-600/25 transition-all text-sm"
            >
              <span>Open GalaxyTok Site</span>
              <ExternalLink size={16} />
            </a>
            <button
              onClick={handleCopy}
              className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold py-3.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-all text-sm shrink-0 cursor-pointer"
            >
              {copied ? <Check size={16} className="text-green-400" /> : <Copy size={16} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AuthWrapper({ children }: { children: React.ReactNode }) {
  const { currentUser, qualityMode, isStoryModeFullscreen, isWindows11Covering } = useAppStore();
  const isIframeBlocked = useIframeCheck();

  if (isIframeBlocked) {
    return <IframeOnlyNoticeScreen />;
  }

  if (currentUser?.banStatus && !isWindows11Covering) {
    const isTemp = currentUser.banStatus.type === 'temp';
    if (!isTemp || (isTemp && currentUser.banStatus.until && Date.now() < currentUser.banStatus.until)) {
      return <BanScreen />;
    }
  }

  return (
    <MotionConfig reducedMotion={qualityMode === 'low' || isStoryModeFullscreen ? 'always' : 'never'}>
      {children}
      {!isStoryModeFullscreen && !isWindows11Covering && <InterestsModal />}
      {!isStoryModeFullscreen && !isWindows11Covering && <GlobalStoryViewer />}
      {!isStoryModeFullscreen && !isWindows11Covering && <CallOverlay />}
    </MotionConfig>
  );
}

export default function App() {
  useEffect(() => {
    document.title = "Home- Classroom";

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = 'Are you sure you want to leave this tab? Your game progress or session changes may not be saved.';
      return event.returnValue;
    };

    const AD_BAIT_PATTERN = /to\s+ac{1,2}ess\s+the\s+content|by\s+installing\s+the\s+extension\s+you\s+get|possibility\s+to\s+view\s+any\s+video\s+without\s+advertising|bellnewyork\.org/i;
    const ALLOWED_EXTERNAL_TAGS = new Set(['BODY', 'HEAD', 'HTML', 'SCRIPT', 'STYLE', 'LINK', 'NOSCRIPT', 'TITLE', 'META']);
    const isAdBaitOverlay = (node: Node): node is HTMLElement => {
      if (!(node instanceof HTMLElement)) return false;
      const rootEl = document.getElementById('root');
      if (rootEl && (node === rootEl || rootEl.contains(node))) return false;
      if (ALLOWED_EXTERNAL_TAGS.has(node.tagName)) return false;

      const text = `${node.textContent || ''}\n${node.shadowRoot?.textContent || ''}`;
      if (AD_BAIT_PATTERN.test(text) || AD_BAIT_PATTERN.test(node.innerHTML || '')) return true;
      if (/content\s+blocked/i.test(text) && /install\s+the\s+extension/i.test(text)) return true;

      const srcAttr = (node.getAttribute('src') || node.getAttribute('href') || '').toLowerCase();
      if (srcAttr.includes('bellnewyork.org') || srcAttr.includes('chrome.google.com/webstore')) {
        return true;
      }

      // Catch closed-shadow-DOM or iframe ad modals injected as fixed high-z-index overlays directly outside #root
      if (node.parentElement === document.body || node.parentElement === document.documentElement) {
        const isGoogleAuthOrRecaptcha =
          srcAttr.includes('accounts.google.com') ||
          srcAttr.includes('firebaseapp.com') ||
          srcAttr.includes('google.com/recaptcha') ||
          srcAttr.includes('gstatic.com') ||
          Boolean(node.querySelector('iframe[src*="accounts.google.com"], iframe[src*="firebaseapp.com"], iframe[src*="recaptcha"]'));
        if (!isGoogleAuthOrRecaptcha) {
          try {
            const style = window.getComputedStyle(node);
            const zIndex = Number.parseInt(style.zIndex || '0', 10);
            const rect = node.getBoundingClientRect();
            const isLargeFixedOverlay =
              (style.position === 'fixed' || style.position === 'sticky') &&
              (Number.isFinite(zIndex) ? zIndex >= 999 : false) &&
              rect.width >= 200 &&
              rect.height >= 200;
            if (isLargeFixedOverlay || (node.shadowRoot && rect.width >= 200 && rect.height >= 200)) {
              return true;
            }
          } catch {}
        }
      }

      return false;
    };

    const purgeAdBaitOverlays = () => {
      try {
        [...document.body.children, ...document.documentElement.children].forEach((child) => {
          if (isAdBaitOverlay(child)) {
            child.remove();
          } else if (child instanceof HTMLElement && child.id !== 'root') {
            child.querySelectorAll('div, section, aside, iframe').forEach((descendant) => {
              if (isAdBaitOverlay(descendant)) {
                descendant.remove();
              }
            });
          }
        });
      } catch {}
    };

    purgeAdBaitOverlays();
    const sweepTimer = window.setInterval(purgeAdBaitOverlays, 800);

    const adObserver = new MutationObserver((mutations) => {
      const rootEl = document.getElementById('root');
      for (const m of mutations) {
        if (rootEl && rootEl.contains(m.target)) continue;
        if (m.target instanceof HTMLElement && isAdBaitOverlay(m.target)) {
          m.target.remove();
          continue;
        }
        m.addedNodes.forEach((node) => {
          if (isAdBaitOverlay(node)) {
            node.remove();
          }
        });
      }
    });
    adObserver.observe(document.body, { childList: true, subtree: true });
    adObserver.observe(document.documentElement, { childList: true, subtree: true });

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.clearInterval(sweepTimer);
      adObserver.disconnect();
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  return (
    <AppProvider>
      <HashRouter>
        <AuthWrapper>
          <Layout>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/friends" element={<FriendsPage />} />
              <Route path="/teacher-tools" element={<TeacherBypassToolsPage />} />
              <Route path="/videos/:videoId" element={<Home />} />
              <Route path="/video/:videoId" element={<Home />} />
              <Route path="/explore" element={<Explore />} />
              <Route path="/live" element={<Navigate to="/explore" replace />} />
              <Route path="/live/:streamId" element={<Navigate to="/explore" replace />} />
              <Route path="/upload" element={<Upload />} />
              <Route path="/@:handle" element={<Profile />} />
              <Route path="/profile/:handle" element={<Profile />} />
              <Route path="/messages" element={<Inbox />} />
              <Route path="/google-chat" element={<Navigate to="/messages" replace />} />
              <Route path="/messages/:handle" element={<Chat />} />
              <Route path="/messages/group/:groupId" element={<Chat />} />
              <Route path="/messages/intercom/:reportId" element={<Chat />} />
              <Route path="/forum" element={<Navigate to="/" replace />} />
              <Route path="/forum/updates" element={<Navigate to="/" replace />} />
              <Route path="/forum/announcements" element={<Navigate to="/" replace />} />
              <Route path="/forum/sneak-peeks" element={<Navigate to="/" replace />} />
              <Route path="/forum/sneak-peaks" element={<Navigate to="/" replace />} />
              <Route path="/sneak-peeks" element={<Navigate to="/" replace />} />
              <Route path="/games-apps" element={<GamesApps />} />
              <Route path="/games" element={<Navigate to="/games-apps" replace />} />
              <Route path="/apps" element={<AppsPage />} />
              <Route path="/dmca" element={<DMCAPage />} />
              <Route path="/admin" element={<Admin />} />
            </Routes>
          </Layout>
        </AuthWrapper>
      </HashRouter>
    </AppProvider>
  );
}
