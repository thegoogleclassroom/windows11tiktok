import React, { useState } from 'react';
import { useAppStore } from '../store';
import { saveUsers, updateUser, getUserByEmail, getUserFresh, getBannedUserByDeviceId, isReadQuotaBlocked, upsertUserInCache } from '../lib/db';
import { User } from '../types';
import { signInWithGoogle, signInAsGuest } from '../lib/firebase';
import { Loader2, HelpCircle, X, ChevronRight, Mail, KeyRound, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getDeviceId } from '../lib/utils';

const QUOTA_AUTH_ERROR =
  'Daily database read quota is currently full. New account verification and uncached sign-ins will resume after the daily reset.';

export function AuthModal({ onClose }: { onClose: () => void }) {
  const { setCurrentUser } = useAppStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);

  const syncUserToDb = async (email: string, displayName: string | null, photoURL: string | null) => {
    const normalizedEmail = email.trim().toLowerCase();
    const matchedUser = await getUserByEmail(email);
    const existingUser = matchedUser
      ? ((await getUserFresh(matchedUser.id)) || matchedUser)
      : null;
    const deviceId = getDeviceId();
    const isOwner = normalizedEmail === 'zaellacruze1@gmail.com';
    
    if (existingUser) {
      const now = Date.now();
      const updates: Partial<User> = {
        lastActive: now,
        lastAction: 'Logged in',
      };
      existingUser.lastActive = now;
      existingUser.lastAction = 'Logged in';
      if (isOwner && existingUser.role !== 'owner') {
        updates.role = 'owner';
        existingUser.role = 'owner';
      }
      if (!existingUser.deviceId) {
        updates.deviceId = deviceId;
        existingUser.deviceId = deviceId;
      }
      await updateUser(existingUser.id, updates);
      upsertUserInCache(existingUser);
      return existingUser;
    }

    if (isReadQuotaBlocked()) {
      throw new Error(QUOTA_AUTH_ERROR);
    }

    const createdAtNow = Date.now();
    const newUser: User = {
      id: Math.random().toString(36).substr(2, 9),
      email,
      username: displayName || email.split('@')[0],
      handle: (displayName ? displayName.replace(/\s+/g, '').toLowerCase() : email.split('@')[0]) + Math.floor(Math.random() * 1000),
      avatarUrl: photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${email}`,
      bio: isOwner ? 'Owner of GalaxyTok' : 'BETA user :D',
      following: [],
      followers: [],
      isPrivate: false,
      deviceId,
      role: isOwner ? 'owner' : 'user',
      createdAt: createdAtNow,
      lastActive: createdAtNow,
      lastAction: 'Joined GalaxyTok',
    };

    const linkedBan = await getBannedUserByDeviceId(deviceId);
    if (linkedBan) {
      const baseReason = linkedBan.banStatus?.reason?.trim();
      newUser.banStatus = {
        type: 'hwid',
        linkedAccount: linkedBan.handle,
        reason: baseReason
          ? `${baseReason} (Device linked to banned account @${linkedBan.handle})`
          : 'This device is linked to a banned account.'
      };
    }
    
    upsertUserInCache(newUser);
    await saveUsers([newUser]);
    return newUser;
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter your email and password');
      return;
    }

    if (!trimmedEmail.includes('@') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter your full email including @student.jths.org or @gmail.com (Example: ******.******@student.jths.org).');
      return;
    }
    
    setLoading(true);
    
    try {
      if (trimmedEmail === 'zaellacruze1@gmail.com' && password === 'nohorse') {
        await signInAsGuest();
        const user = await syncUserToDb(trimmedEmail, 'Zaella Cruze', null);
        setCurrentUser(user);
        onClose();
        return;
      }
      
      const matchedUser = await getUserByEmail(trimmedEmail);

      if (isSignUp) {
        if (matchedUser) {
          setError('User already exists. Please log in.');
          setLoading(false);
          return;
        }
        if (isReadQuotaBlocked()) {
          setError(QUOTA_AUTH_ERROR);
          setLoading(false);
          return;
        }
        const newUser = await syncUserToDb(trimmedEmail, null, null);
        setCurrentUser(newUser);
        onClose();
      } else {
        if (!matchedUser) {
          if (isReadQuotaBlocked()) {
            setError(QUOTA_AUTH_ERROR);
          } else {
            setError('User not found. Please sign up or use Google Sign-in.');
          }
          setLoading(false);
          return;
        }
        const freshUser = (await getUserFresh(matchedUser.id)) || matchedUser;
        upsertUserInCache(freshUser);
        setCurrentUser(freshUser);
        onClose();
      }
    } catch (err: any) {
      setError(err?.message || 'An error occurred during authentication.');
    } finally {
      setLoading(false);
    }
  };

  const handleGmailLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const firebaseUser = await signInWithGoogle();
      if (firebaseUser.email) {
        const user = await syncUserToDb(firebaseUser.email, firebaseUser.displayName, firebaseUser.photoURL);
        setCurrentUser(user);
        onClose();
      } else {
        setError('Google login failed to provide an email.');
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Google Sign-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="flex flex-col md:flex-row items-center justify-center gap-4 w-full max-w-4xl my-auto">
        <motion.div
          layout
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-purple-500/25 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 relative shrink-0"
        >
          <div className="p-6">
            <h2 className="font-display text-2xl font-black text-center mb-1 text-zinc-900 dark:text-white">
              {isSignUp ? 'Sign up for GalaxyTok' : 'Log in to GalaxyTok'}
            </h2>
            <p className="text-xs text-center text-zinc-500 dark:text-zinc-400 mb-5">
              Connect across schools on GalaxyTok V3
            </p>
            
            <form onSubmit={handleAuth} noValidate className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Email</label>
                <input 
                  type="email"
                  name="email"
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full px-4 py-2 bg-zinc-100 dark:bg-zinc-800 border-transparent focus:bg-white dark:focus:bg-zinc-900 focus:border-purple-500 focus:ring-2 focus:ring-purple-500 rounded-lg outline-none text-zinc-900 dark:text-white transition-all"
                  placeholder="******.******@student.jths.org"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Password</label>
                <input 
                  type="password"
                  name="password"
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full px-4 py-2 bg-zinc-100 dark:bg-zinc-800 border-transparent focus:bg-white dark:focus:bg-zinc-900 focus:border-purple-500 focus:ring-2 focus:ring-purple-500 rounded-lg outline-none text-zinc-900 dark:text-white transition-all"
                  placeholder="Password"
                />
              </div>
              
              {error && <p className="text-red-500 text-sm text-center font-medium bg-red-100 dark:bg-red-900/30 p-2 rounded">{error}</p>}
              
              <button 
                type="submit" 
                disabled={loading}
                className="w-full flex justify-center items-center h-12 bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-600 hover:opacity-95 text-white font-semibold rounded-lg transition-all shadow-lg shadow-purple-500/20 disabled:opacity-50"
              >
                {loading ? <Loader2 className="animate-spin" size={20} /> : (isSignUp ? 'Sign up' : 'Log in')}
              </button>
            </form>

            <div className="mt-6 flex items-center justify-between">
              <span className="border-b border-zinc-200 dark:border-zinc-700 w-1/5"></span>
              <span className="text-xs text-center text-zinc-500 uppercase font-medium">Or continue with</span>
              <span className="border-b border-zinc-200 dark:border-zinc-700 w-1/5"></span>
            </div>

            <button 
              onClick={handleGmailLogin}
              disabled={loading}
              className="mt-6 w-full flex items-center justify-center h-12 gap-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-medium rounded-lg transition-colors disabled:opacity-50 shadow-sm"
            >
              {loading ? (
                <>
                  <Loader2 className="animate-spin" size={20} />
                  <span>Connecting...</span>
                </>
              ) : (
                <>
                  <svg viewBox="0 0 24 24" className="w-5 h-5">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                  </svg>
                  <span>Continue with Google</span>
                </>
              )}
            </button>
          </div>
          
          <div className="bg-zinc-50 dark:bg-zinc-950 p-4 text-center">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
              <button onClick={() => setIsSignUp(!isSignUp)} className="text-pink-600 font-semibold hover:underline" disabled={loading}>
                {isSignUp ? 'Log in' : 'Sign up'}
              </button>
            </p>
          </div>
          
          {/* Close Button if we want them to browse as guest */}
          <button onClick={onClose} className="absolute top-4 right-4 text-zinc-500 hover:text-zinc-800 dark:hover:text-white" disabled={loading}>
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </motion.div>

        {/* Companion Button / Expanding Right-Side Help Modal */}
        <AnimatePresence mode="wait" initial={false}>
          {!showHelpModal ? (
            <motion.button
              key="auth-help-trigger"
              layoutId="auth-help-card"
              type="button"
              onClick={() => setShowHelpModal(true)}
              initial={{ opacity: 0, x: -10, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="group flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-pink-500/60 text-zinc-800 dark:text-zinc-100 shadow-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <HelpCircle size={18} className="text-pink-500 shrink-0" />
              <span className="text-sm font-semibold">Cannot Log in/Sign Up?</span>
              <ChevronRight size={16} className="text-zinc-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </motion.button>
          ) : (
            <motion.div
              key="auth-help-expanded"
              layoutId="auth-help-card"
              initial={{ opacity: 0, x: -16, scale: 0.94 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -16, scale: 0.94 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white dark:bg-zinc-900 w-full max-w-sm rounded-2xl shadow-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden relative shrink-0"
            >
              <div className="p-6">
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-pink-500/15 border border-pink-500/30 flex items-center justify-center text-pink-500 shrink-0">
                      <HelpCircle size={18} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-zinc-900 dark:text-white leading-tight">
                        How to sign in / log in
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Follow these quick steps
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowHelpModal(false)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    aria-label="Close login help"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="p-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed mb-4">
                  <span className="font-bold text-zinc-900 dark:text-white">[How to sign in/log in]:</span>{' '}
                  Put in your student gmail, Example:{' '}
                  <span className="font-mono font-semibold text-pink-600 dark:text-pink-400">
                    ******.******@student.jths.org
                  </span>
                  , then type in a fake password that you would remember at all times, then your in.
                </div>

                <ol className="space-y-3 text-sm text-zinc-700 dark:text-zinc-300">
                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-lg bg-pink-500/15 text-pink-600 dark:text-pink-400 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <div>
                      <p className="font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                        <Mail size={14} className="text-pink-500 shrink-0" />
                        Put in your full student Gmail
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Include the ending like <span className="font-mono text-zinc-700 dark:text-zinc-200">@student.jths.org</span> or <span className="font-mono text-zinc-700 dark:text-zinc-200">@gmail.com</span> (Example: <span className="font-mono text-pink-500">******.******@student.jths.org</span>).
                      </p>
                    </div>
                  </li>

                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-lg bg-pink-500/15 text-pink-600 dark:text-pink-400 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <div>
                      <p className="font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                        <KeyRound size={14} className="text-pink-500 shrink-0" />
                        Type in a fake password
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Pick a fake password that you will remember at all times so you can log back in later.
                      </p>
                    </div>
                  </li>

                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <div>
                      <p className="font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                        <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                        Then you&apos;re in!
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Tap <span className="font-semibold text-zinc-800 dark:text-zinc-200">{isSignUp ? 'Sign up' : 'Log in'}</span> once your full email and password are filled out.
                      </p>
                    </div>
                  </li>
                </ol>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

