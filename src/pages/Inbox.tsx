import React, { useEffect, useState, useCallback } from 'react';
import { useAppStore } from '../store';
import { getNotificationsForUser, getMessagesForUser, getUsers, getGroupChatsForUser, saveGroupChats, getReports, getReportsForUser, addReport, isFirebasePartDisabledNow, FIREBASE_OUTAGE_MESSAGE } from '../lib/db';
import {
  initGoogleChatAuth,
  googleChatSignIn,
  getGoogleChatAccessToken,
  disconnectGoogleChatSession,
  listGoogleChatSpaces,
  createGoogleChatSpace,
  listGoogleChatMessages,
  listGoogleChatMemberships,
  sendGoogleChatMessage,
  updateGoogleChatMessage,
  deleteGoogleChatMessage,
  addGoogleChatReaction,
  GoogleChatSpace,
  GoogleChatMessage,
  GoogleChatMembership,
  GoogleChatApiError,
  GOOGLE_CHAT_APP_CONFIG_URL,
} from '../lib/firebase';
import { AppNotification, Message, User, GroupChat, Report } from '../types';
import { Heart, MessageCircle, UserPlus, Bell, ShieldCheck, Users, Plus, X, Search, Check, LifeBuoy, Phone, Activity, Server, Database, Sparkles, Youtube, ShieldAlert, Paperclip, RefreshCw, Send, Trash2, Edit3, ExternalLink, Loader2, ArrowLeft, LogOut, AlertTriangle, Hash } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { checkSystemHealth, SystemStatus } from '../lib/diagnostics';
import { HolographicBadge } from '../components/UIPolish';

type InboxTab = 'activity' | 'messages' | 'groups' | 'google_chat';

type PendingGoogleChatMutation =
  | { type: 'create_space'; displayName: string }
  | { type: 'send_message'; spaceName: string; spaceLabel: string; text: string }
  | { type: 'edit_message'; messageName: string; originalText: string; newText: string }
  | { type: 'delete_message'; messageName: string; previewText: string }
  | { type: 'add_reaction'; messageName: string; emoji: string; previewText: string };

export function Inbox({ initialTab }: { initialTab?: InboxTab } = {}) {
  const { 
    currentUser, 
    setCallData, 
    setIsCalling 
  } = useAppStore();
  const [searchParams] = useSearchParams();
  const resolvedInitialTab: InboxTab =
    initialTab && initialTab !== 'google_chat' ? initialTab : 'activity';
  const [notifications, setNotifications] = useState<(AppNotification & { fromUser: User })[]>([]);
  const [conversations, setConversations] = useState<{ user?: User, group?: GroupChat, lastMessage: Message }[]>([]);
  const [intercomReports, setIntercomReports] = useState<Report[]>([]);
  const [activeTab, setActiveTab] = useState<InboxTab>(resolvedInitialTab);
  const [showNotificationPrompt, setShowNotificationPrompt] = useState(false);

  // Google Chat Workspace state (token cached strictly in memory)
  const [needsGoogleChatAuth, setNeedsGoogleChatAuth] = useState(true);
  const [googleChatToken, setGoogleChatToken] = useState<string | null>(null);
  const [googleChatAccount, setGoogleChatAccount] = useState<{ email: string; displayName: string } | null>(null);
  const [isGoogleChatSigningIn, setIsGoogleChatSigningIn] = useState(false);
  const [googleChatSpaces, setGoogleChatSpaces] = useState<GoogleChatSpace[]>([]);
  const [selectedGoogleSpace, setSelectedGoogleSpace] = useState<GoogleChatSpace | null>(null);
  const [googleChatMessages, setGoogleChatMessages] = useState<GoogleChatMessage[]>([]);
  const [googleChatMembers, setGoogleChatMembers] = useState<GoogleChatMembership[]>([]);
  const [showGoogleMembers, setShowGoogleMembers] = useState(false);
  const [loadingGoogleSpaces, setLoadingGoogleSpaces] = useState(false);
  const [loadingGoogleMessages, setLoadingGoogleMessages] = useState(false);
  const [googleChatDraft, setGoogleChatDraft] = useState('');
  const [newSpaceName, setNewSpaceName] = useState('');
  const [showNewSpaceForm, setShowNewSpaceForm] = useState(false);
  const [editingMessageName, setEditingMessageName] = useState<string | null>(null);
  const [editingMessageText, setEditingMessageText] = useState('');
  const [googleChatError, setGoogleChatError] = useState<{
    message: string;
    needsAppConfig?: boolean;
    isConsumerAccountError?: boolean;
  } | null>(null);
  const [pendingChatMutation, setPendingChatMutation] = useState<PendingGoogleChatMutation | null>(null);
  const [executingChatMutation, setExecutingChatMutation] = useState(false);
  
  // Support state
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [supportReason, setSupportReason] = useState('');
  const [supportMediaUrl, setSupportMediaUrl] = useState('');
  const [supportMediaType, setSupportMediaType] = useState<'image' | 'video' | undefined>(undefined);
  const [supportMediaUploading, setSupportMediaUploading] = useState(false);
  const [supportMediaError, setSupportMediaError] = useState<string | null>(null);
  const [supportSubmitted, setSupportSubmitted] = useState(false);

  // Diagnostics state
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [diagnosticsStatus, setDiagnosticsStatus] = useState<SystemStatus | null>(null);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  
  // Group creation state
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [friendsList, setFriendsList] = useState<User[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!currentUser) return;
    setShowNotificationPrompt(localStorage.getItem('notificationPromptDismissed') !== 'true');
    
    const loadInbox = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const isStaff = currentUser.role === 'staff' || currentUser.role === 'owner';
      const [allUsers, userRawNotifs, userGroups, relevantReports] = await Promise.all([
        getUsers(),
        getNotificationsForUser(currentUser.id),
        getGroupChatsForUser(currentUser.id),
        isStaff ? getReports() : getReportsForUser(currentUser.id)
      ]);
      const groupIds = userGroups.map(g => g.id);
      const userMsgs = await getMessagesForUser(currentUser.id, groupIds);

      const relevantIntercoms = relevantReports
        .filter(r => r.intercomStatus && (r.reporterId === currentUser.id || (isStaff && r.intercomStaffId === currentUser.id)))
        .sort((a, b) => (b.intercomUpdatedAt || b.timestamp) - (a.intercomUpdatedAt || a.timestamp));
      setIntercomReports(relevantIntercoms);
      
      const userNotifs = userRawNotifs
        .filter(n => n.userId === currentUser.id)
        .map(n => ({ 
          ...n, 
          fromUser: allUsers.find(u => u.id === n.fromUserId) || {
            id: n.fromUserId || 'system',
            username: 'GalaxyTok Staff',
            handle: 'staff',
            avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=staff',
            email: 'staff@galaxytok.local',
            bio: 'Official GalaxyTok Team',
            following: [],
            followers: [],
            isPrivate: false
          }
        }))
        .sort((a, b) => b.timestamp - a.timestamp);
      
      // Filter direct messages
      const dmMsgs = userMsgs.filter(m => !m.groupId && (m.fromUserId === currentUser.id || m.toUserId === currentUser.id));
      
      // Filter group messages
      const groupMsgs = userMsgs.filter(m => m.groupId && (groupIds || []).includes(m.groupId));
      
      const convosMap = new Map<string, { user?: User, group?: GroupChat, lastMessage: Message }>();
      
      // Add DMs to map
      dmMsgs.forEach(m => {
        const otherId = m.fromUserId === currentUser.id ? m.toUserId! : m.fromUserId;
        const existing = convosMap.get(`dm_${otherId}`);
        if (!existing || existing.lastMessage.timestamp < m.timestamp) {
          const otherUser = allUsers.find(u => u.id === otherId);
          if (otherUser) {
            convosMap.set(`dm_${otherId}`, { user: otherUser, lastMessage: m });
          }
        }
      });
      
      // Add Groups to map
      userGroups.forEach(g => {
        const lastMsg = groupMsgs.filter(m => m.groupId === g.id).sort((a, b) => b.timestamp - a.timestamp)[0];
        if (lastMsg) {
          convosMap.set(`group_${g.id}`, { group: g, lastMessage: lastMsg });
        } else {
          // Placeholder for empty groups
          convosMap.set(`group_${g.id}`, { 
            group: g, 
            lastMessage: { 
              id: 'initial', 
              fromUserId: 'system', 
              content: 'Group created', 
              timestamp: g.createdAt 
            } 
          });
        }
      });
      
      const convos = Array.from(convosMap.values())
        .sort((a, b) => b.lastMessage.timestamp - a.lastMessage.timestamp);
      
      // Filter friends for group creation (following each other)
      const friends = allUsers.filter(u => 
        u.id !== currentUser.id && 
        (currentUser.following || []).includes(u.id) && 
        (u.following || []).includes(currentUser.id)
      );
      
      setNotifications(userNotifs);
      setConversations(convos);
      setFriendsList(friends);
    };
    
    loadInbox();
    const interval = setInterval(loadInbox, 180_000);
    const onVisibility = () => {
      if (!document.hidden) void loadInbox();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [currentUser]);

  const createGroup = async () => {
    if (!groupName.trim() || selectedFriends.length === 0 || !currentUser) return;
    if (isFirebasePartDisabledNow('chat')) {
      setSupportMediaError(FIREBASE_OUTAGE_MESSAGE);
      return;
    }
    
    const newGroup: GroupChat = {
      id: `group_${Date.now()}`,
      name: groupName.trim(),
      ownerId: currentUser.id,
      admins: [currentUser.id], // Creator is default admin
      members: [currentUser.id, ...selectedFriends],
      createdAt: Date.now(),
      avatarUrl: `https://api.dicebear.com/7.x/identicon/svg?seed=${groupName}`
    };
    
    await saveGroupChats([newGroup]);
    
    setShowCreateGroup(false);
    setGroupName('');
    setSelectedFriends([]);
  };

  const toggleFriendSelection = (id: string) => {
    setSelectedFriends(prev => 
      prev.includes(id) ? prev.filter(fid => fid !== id) : [...prev, id]
    );
  };

  const chooseNotifications = async (enabled: boolean) => {
    localStorage.setItem('notificationPromptDismissed', 'true');
    setShowNotificationPrompt(false);
    if (enabled && 'Notification' in window) await window.Notification.requestPermission();
  };

  const handleSupportMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSupportMediaError(null);
    setSupportMediaUploading(true);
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
      setSupportMediaUploading(false);
    }
  };

  const submitSupport = async () => {
    if (!supportReason.trim() || !currentUser) return;
    if (isFirebasePartDisabledNow('support_reports')) {
      setSupportMediaError(FIREBASE_OUTAGE_MESSAGE);
      return;
    }
    await addReport({
      reporterId: currentUser.id,
      reason: supportReason.trim(),
      status: 'pending',
      timestamp: Date.now(),
      category: 'support',
      ...(supportMediaUrl ? { mediaUrl: supportMediaUrl, mediaType: supportMediaType } : {})
    });
    setSupportSubmitted(true);
    setTimeout(() => {
      setShowSupportModal(false);
      setSupportSubmitted(false);
      setSupportReason('');
      setSupportMediaUrl('');
      setSupportMediaType(undefined);
      setSupportMediaError(null);
    }, 2000);
  };

  useEffect(() => {
    if (initialTab && initialTab !== 'google_chat') {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const handleGoogleChatApiError = useCallback((err: any) => {
    if (err instanceof GoogleChatApiError) {
      if (err.needsAuth) {
        setGoogleChatToken(null);
        setNeedsGoogleChatAuth(true);
      }
      setGoogleChatError({
        message: err.message,
        needsAppConfig: err.needsAppConfig,
        isConsumerAccountError: err.isConsumerAccountError,
      });
      return;
    }
    setGoogleChatError({
      message: err?.message || 'Unable to communicate with Google Chat API.',
    });
  }, []);

  const fetchSpacesWithToken = useCallback(async (token: string) => {
    setLoadingGoogleSpaces(true);
    setGoogleChatError(null);
    try {
      const spaces = await listGoogleChatSpaces(token);
      setGoogleChatSpaces(spaces);
    } catch (err) {
      handleGoogleChatApiError(err);
    } finally {
      setLoadingGoogleSpaces(false);
    }
  }, [handleGoogleChatApiError]);

  const fetchSpaceThread = useCallback(async (token: string, spaceName: string) => {
    setLoadingGoogleMessages(true);
    setGoogleChatError(null);
    try {
      const [msgs, members] = await Promise.all([
        listGoogleChatMessages(token, spaceName),
        listGoogleChatMemberships(token, spaceName).catch(() => [] as GoogleChatMembership[]),
      ]);
      setGoogleChatMessages(msgs);
      setGoogleChatMembers(members);
    } catch (err) {
      handleGoogleChatApiError(err);
    } finally {
      setLoadingGoogleMessages(false);
    }
  }, [handleGoogleChatApiError]);

  useEffect(() => {
    const unsub = initGoogleChatAuth(
      (fbUser, token) => {
        setGoogleChatToken(token);
        setGoogleChatAccount({
          email: fbUser.email || '',
          displayName: fbUser.displayName || fbUser.email || 'Google Workspace User',
        });
        setNeedsGoogleChatAuth(false);
      },
      () => {
        setGoogleChatToken(null);
        setNeedsGoogleChatAuth(true);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (activeTab !== 'google_chat') return;
    getGoogleChatAccessToken().then((token) => {
      if (token) {
        setGoogleChatToken(token);
        setNeedsGoogleChatAuth(false);
        void fetchSpacesWithToken(token);
      } else {
        setNeedsGoogleChatAuth(true);
      }
    });
  }, [activeTab, fetchSpacesWithToken]);

  const handleGoogleChatLogin = async () => {
    setIsGoogleChatSigningIn(true);
    setGoogleChatError(null);
    try {
      const result = await googleChatSignIn();
      setGoogleChatToken(result.accessToken);
      setGoogleChatAccount({
        email: result.user.email || '',
        displayName: result.user.displayName || result.user.email || 'Google Workspace User',
      });
      setNeedsGoogleChatAuth(false);
      await fetchSpacesWithToken(result.accessToken);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setGoogleChatError({
          message: 'Sign-in popup was closed before completing Google authentication. Click "Sign in with Google" to try again.',
        });
      } else if (code === 'auth/popup-blocked') {
        setGoogleChatError({
          message: 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.',
        });
      } else {
        setGoogleChatError({
          message: err?.message || 'Google Sign-in failed. Please try again.',
        });
      }
    } finally {
      setIsGoogleChatSigningIn(false);
    }
  };

  const handleConfirmChatMutation = async () => {
    if (!pendingChatMutation) return;
    const token = googleChatToken || (await getGoogleChatAccessToken());
    if (!token) {
      setPendingChatMutation(null);
      setNeedsGoogleChatAuth(true);
      return;
    }
    setExecutingChatMutation(true);
    setGoogleChatError(null);
    try {
      if (pendingChatMutation.type === 'create_space') {
        const created = await createGoogleChatSpace(token, pendingChatMutation.displayName);
        setShowNewSpaceForm(false);
        setNewSpaceName('');
        await fetchSpacesWithToken(token);
        setSelectedGoogleSpace(created);
        await fetchSpaceThread(token, created.name);
      } else if (pendingChatMutation.type === 'send_message') {
        await sendGoogleChatMessage(token, pendingChatMutation.spaceName, pendingChatMutation.text);
        setGoogleChatDraft('');
        await fetchSpaceThread(token, pendingChatMutation.spaceName);
      } else if (pendingChatMutation.type === 'edit_message') {
        await updateGoogleChatMessage(token, pendingChatMutation.messageName, pendingChatMutation.newText);
        setEditingMessageName(null);
        setEditingMessageText('');
        if (selectedGoogleSpace) {
          await fetchSpaceThread(token, selectedGoogleSpace.name);
        }
      } else if (pendingChatMutation.type === 'delete_message') {
        await deleteGoogleChatMessage(token, pendingChatMutation.messageName);
        if (selectedGoogleSpace) {
          await fetchSpaceThread(token, selectedGoogleSpace.name);
        }
      } else if (pendingChatMutation.type === 'add_reaction') {
        await addGoogleChatReaction(token, pendingChatMutation.messageName, pendingChatMutation.emoji);
        if (selectedGoogleSpace) {
          await fetchSpaceThread(token, selectedGoogleSpace.name);
        }
      }
      setPendingChatMutation(null);
    } catch (err) {
      setPendingChatMutation(null);
      handleGoogleChatApiError(err);
    } finally {
      setExecutingChatMutation(false);
    }
  };

  if (!currentUser) {
    return (
      <div className="p-8 text-center space-y-4">
        <p>Please log in to view your inbox.</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto border-x border-zinc-200 dark:border-zinc-800 h-full flex flex-col bg-white dark:bg-zinc-950 relative">
      <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between sticky top-0 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md z-10">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold">Inbox</h1>
          <div className="flex items-center gap-2">
            <button 
              onClick={async () => {
                setShowDiagnostics(true);
                setIsCheckingHealth(true);
                const status = await checkSystemHealth();
                setDiagnosticsStatus(status);
                setIsCheckingHealth(false);
              }}
              className="flex items-center gap-1.5 px-3 py-1 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-full transition-colors text-[10px] font-black uppercase tracking-wider text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            >
              <Activity size={12} className="text-emerald-500" />
              System Status
            </button>
            <button 
              onClick={() => setShowSupportModal(true)}
              className="flex items-center gap-1.5 px-3 py-1 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-full transition-colors text-xs font-bold"
            >
              <LifeBuoy size={14} className="text-pink-600" />
              Support
            </button>
          </div>
        </div>
        {activeTab === 'messages' && (
          <button 
            onClick={() => setShowCreateGroup(true)}
            className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-full transition-colors text-pink-600"
          >
            <Plus size={24} />
          </button>
        )}
      </div>
      
      {showNotificationPrompt && (
        <div className="m-4 p-4 rounded-xl border border-pink-200 dark:border-pink-900 bg-pink-50 dark:bg-pink-950/30 animate-in slide-in-from-top-4">
          <p className="font-semibold">Do you want real time notifications?</p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">This will allow you to get notifications from others when you're not in the website.</p>
          <div className="flex gap-2 mt-3">
            <button onClick={() => chooseNotifications(true)} className="px-4 py-2 rounded-lg bg-pink-600 text-white font-semibold">Yes</button>
            <button onClick={() => chooseNotifications(false)} className="px-4 py-2 rounded-lg bg-zinc-200 dark:bg-zinc-800 font-semibold">No</button>
          </div>
        </div>
      )}
      
      <div className="flex border-b border-zinc-200 dark:border-zinc-800 shrink-0 overflow-x-auto">
        {currentUser && (
          <>
            <button 
              onClick={() => setActiveTab('activity')}
              className={`flex-1 py-4 px-2 font-semibold text-sm whitespace-nowrap ${activeTab === 'activity' ? 'text-zinc-900 dark:text-white border-b-2 border-zinc-900 dark:border-white' : 'text-zinc-500'}`}
            >
              Activity
            </button>
            <button 
              onClick={() => setActiveTab('messages')}
              className={`flex-1 py-4 px-2 font-semibold text-sm whitespace-nowrap ${activeTab === 'messages' ? 'text-zinc-900 dark:text-white border-b-2 border-zinc-900 dark:border-white' : 'text-zinc-500'}`}
            >
              People
            </button>
            <button 
              onClick={() => setActiveTab('groups')}
              className={`flex-1 py-4 px-2 font-semibold text-sm whitespace-nowrap ${activeTab === 'groups' ? 'text-zinc-900 dark:text-white border-b-2 border-zinc-900 dark:border-white' : 'text-zinc-500'}`}
            >
              Groups
            </button>
          </>
        )}
      </div>
      
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'activity' ? (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-zinc-500 flex flex-col items-center">
                <Bell size={48} className="mb-4 text-zinc-300 dark:text-zinc-700" />
                <p>No new activity</p>
              </div>
            ) : (
              notifications.map(n => (
                <div key={n.id} className="p-4 flex items-center gap-4 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors">
                  <div className="relative">
                    <img src={n.fromUser.avatarUrl || undefined} alt="" className="w-12 h-12 rounded-full bg-zinc-200 dark:bg-zinc-800 object-cover" />
                    <div className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-full border-2 border-white dark:border-zinc-950 flex items-center justify-center text-white
                      ${n.type === 'like' ? 'bg-pink-600' : n.type === 'follow' ? 'bg-blue-500' : n.type === 'forum_announcement' ? 'bg-[#5865F2]' : n.type === 'tradient_reward' ? 'bg-indigo-600' : n.type === 'moderation' ? 'bg-amber-600' : n.type === 'intercom' ? 'bg-emerald-600' : 'bg-green-500'}`}>
                      {n.type === 'like' && <Heart size={12} className="fill-current" />}
                      {n.type === 'follow' && <UserPlus size={12} />}
                      {n.type === 'mention' && <span className="text-[10px] font-bold">@</span>}
                      {n.type === 'forum_announcement' && <span className="text-[10px]">📢</span>}
                      {n.type === 'tradient_reward' && <ShieldCheck size={12} />}
                      {n.type === 'moderation' && <ShieldAlert size={12} />}
                      {n.type === 'intercom' && <MessageCircle size={12} />}
                    </div>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm">
                      {n.type === 'intercom' && n.reportId ? (
                        <>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">🛡️ Staff Intercom DM:</span>{' '}
                          <span className="text-zinc-800 dark:text-zinc-200">{n.message}</span>{' '}
                          <Link
                            to={`/messages/intercom/${n.reportId}`}
                            className="inline-flex items-center gap-1 ml-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors"
                          >
                            Open Intercom
                          </Link>
                        </>
                      ) : n.type === 'forum_announcement' ? (
                        <>
                          <span className="font-bold text-[#5865F2]">📢 Forum Announcement:</span>{' '}
                          <span className="font-semibold">{n.title || n.message}</span>{' '}
                          <span className="text-xs text-zinc-400">(Forums moved to Discord)</span>
                        </>
                      ) : n.type === 'tradient_reward' ? (
                        <>
                          <Link to={`/profile/${n.fromUser.handle}`} className="font-bold hover:underline">@{n.fromUser.handle}</Link>
                          {' '}
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">awarded you the Tradient Badge!</span>
                          <p className="mt-1 text-zinc-600 dark:text-zinc-300 italic">"{n.message}"</p>
                        </>
                      ) : n.type === 'support_resolved' ? (
                        <>
                          <span className="font-bold text-green-600 dark:text-green-400">✅ Support Resolved:</span>{' '}
                          <span className="text-zinc-800 dark:text-zinc-200">{n.message}</span>
                        </>
                      ) : n.type === 'moderation' ? (
                        <>
                          <span className="font-bold text-amber-600 dark:text-amber-400">⚠️ Moderator Action:</span>{' '}
                          <span className="text-zinc-800 dark:text-zinc-200">{n.message}</span>
                        </>
                      ) : (
                        <>
                          <Link to={`/profile/${n.fromUser.handle}`} className="font-bold hover:underline">{n.fromUser.username}</Link>
                          {' '}
                          {n.type === 'like' ? 'liked your video' : n.type === 'follow' ? 'started following you' : 'mentioned you'}
                        </>
                      )}
                    </p>
                    <span className="text-xs text-zinc-500">{new Date(n.timestamp).toLocaleDateString()}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : activeTab === 'messages' && currentUser ? (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {intercomReports.map(rep => (
              <Link
                key={`intercom_${rep.id}`}
                to={`/messages/intercom/${rep.id}`}
                className="p-4 flex items-center gap-4 bg-emerald-500/5 hover:bg-emerald-500/10 transition-colors"
              >
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <ShieldAlert size={22} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm truncate text-emerald-700 dark:text-emerald-300">
                      Staff Intercom {rep.intercomStaffName ? `with ${rep.intercomStaffName}` : ''}
                    </h3>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                      rep.intercomStatus === 'closed'
                        ? 'bg-red-500/20 text-red-500'
                        : rep.intercomMuted
                        ? 'bg-amber-500/20 text-amber-500'
                        : 'bg-emerald-500/20 text-emerald-500'
                    }`}>
                      {rep.intercomStatus === 'closed' ? 'Closed' : rep.intercomMuted ? 'Muted' : 'Open'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 truncate mt-0.5">{rep.reason}</p>
                </div>
              </Link>
            ))}
            {conversations.filter(c => !c.group).length === 0 && intercomReports.length === 0 ? (
              <div className="p-8 text-center text-zinc-500 flex flex-col items-center">
                <MessageCircle size={48} className="mb-4 text-zinc-300 dark:text-zinc-700" />
                <p>Messages will appear here</p>
              </div>
            ) : (
              conversations.filter(c => !c.group).map(c => {
                const link = `/messages/${c.user!.handle}`;
                return (
                  <Link to={link} key={c.user!.id} className="p-4 flex items-center gap-4 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors privacy-blur-target privacy-dm-blur">
                    <img src={c.user!.avatarUrl || undefined} alt="" className="w-14 h-14 rounded-full bg-zinc-200 dark:bg-zinc-800 object-cover" />
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold truncate flex items-center gap-1">
                        {c.user!.username}
                        {c.user!.isVerified && <HolographicBadge />}
                      </h3>
                      <p className="text-sm text-zinc-500 truncate flex items-center gap-1">
                        {c.lastMessage.fromUserId === currentUser.id ? 'You: ' : ''}
                        {c.lastMessage.content || (c.lastMessage.imageUrl ? '📷 Photo' : c.lastMessage.videoUrl ? '🎥 Video' : c.lastMessage.audioUrl ? '🎤 Voice' : '')}
                      </p>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        ) : activeTab === 'google_chat' ? (
          <div className="p-4 space-y-4">
            {needsGoogleChatAuth || !googleChatToken ? (
              <div className="max-w-lg mx-auto my-6 p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 space-y-5">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-600/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center shrink-0">
                    <MessageCircle size={24} />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-zinc-900 dark:text-white">Connect Google Chat</h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      View spaces, read threads, react, and send messages with your Google Workspace account.
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-700 dark:text-amber-300 space-y-1.5">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>Google Chat Prerequisites</span>
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-[11px] leading-relaxed">
                    <li>
                      Requires a <strong>Business or Enterprise Google Workspace account</strong> with Google Chat access (consumer <code>@gmail.com</code> accounts are not supported).
                    </li>
                    <li>
                      Requires one-time Chat app setup (App name, Avatar URL, Description) on{' '}
                      <a
                        href={GOOGLE_CHAT_APP_CONFIG_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-semibold inline-flex items-center gap-0.5"
                      >
                        Google Chat API Configuration
                        <ExternalLink size={11} />
                      </a>
                      .
                    </li>
                  </ul>
                </div>

                {googleChatError && (
                  <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300 space-y-2">
                    <p className="font-semibold">{googleChatError.message}</p>
                    {googleChatError.needsAppConfig && (
                      <a
                        href={GOOGLE_CHAT_APP_CONFIG_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold text-[11px]"
                      >
                        <span>Configure Chat App in Google Cloud Console</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                )}

                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={handleGoogleChatLogin}
                    disabled={isGoogleChatSigningIn}
                    className="gsi-material-button inline-flex items-center justify-center gap-3 px-5 py-2.5 rounded-md bg-white text-zinc-800 border border-zinc-300 hover:bg-zinc-50 hover:shadow-sm font-medium text-sm transition-all disabled:opacity-60 cursor-pointer shadow-xs"
                  >
                    <div className="gsi-material-button-state" />
                    <div className="gsi-material-button-content-wrapper flex items-center gap-3">
                      <div className="gsi-material-button-icon w-5 h-5 shrink-0">
                        <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-5 h-5 block">
                          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                          <path fill="none" d="M0 0h48v48H0z" />
                        </svg>
                      </div>
                      <span className="gsi-material-button-contents font-semibold">
                        {isGoogleChatSigningIn ? 'Connecting...' : 'Sign in with Google'}
                      </span>
                    </div>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Connected Account Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                      {googleChatAccount?.displayName || 'Google Workspace Connected'}
                    </p>
                    {googleChatAccount?.email && (
                      <p className="text-[11px] text-zinc-500 truncate">{googleChatAccount.email}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewSpaceForm(prev => !prev)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Plus size={14} />
                      <span>New Space</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedGoogleSpace) {
                          void fetchSpaceThread(googleChatToken, selectedGoogleSpace.name);
                        } else {
                          void fetchSpacesWithToken(googleChatToken);
                        }
                      }}
                      className="p-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200"
                      title="Refresh Google Chat"
                    >
                      <RefreshCw size={15} className={loadingGoogleSpaces || loadingGoogleMessages ? 'animate-spin' : ''} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        disconnectGoogleChatSession();
                        setGoogleChatToken(null);
                        setNeedsGoogleChatAuth(true);
                        setSelectedGoogleSpace(null);
                        setGoogleChatSpaces([]);
                        setGoogleChatMessages([]);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-xs font-semibold flex items-center gap-1"
                    >
                      <LogOut size={13} />
                      <span>Disconnect</span>
                    </button>
                  </div>
                </div>

                {showNewSpaceForm && (
                  <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newSpaceName}
                      onChange={e => setNewSpaceName(e.target.value)}
                      placeholder="New Google Chat Space name..."
                      className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-sm outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      disabled={!newSpaceName.trim()}
                      onClick={() =>
                        setPendingChatMutation({
                          type: 'create_space',
                          displayName: newSpaceName.trim(),
                        })
                      }
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold"
                    >
                      Create Space
                    </button>
                  </div>
                )}

                {googleChatError && (
                  <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300 space-y-2">
                    <p className="font-semibold">{googleChatError.message}</p>
                    {googleChatError.needsAppConfig && (
                      <div className="space-y-1">
                        <p className="text-[11px]">
                          Configure your Chat app details (App name, Avatar URL, Description) in Google Cloud Console, then click Refresh.
                        </p>
                        <a
                          href={GOOGLE_CHAT_APP_CONFIG_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold text-[11px]"
                        >
                          <span>Open Google Chat API Configuration</span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    )}
                    {googleChatError.isConsumerAccountError && (
                      <p className="text-[11px]">
                        Note: Google Chat API requires a Business or Enterprise Google Workspace account rather than a consumer <code>@gmail.com</code> account.
                      </p>
                    )}
                  </div>
                )}

                {!selectedGoogleSpace ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                        Your Spaces ({googleChatSpaces.length})
                      </h3>
                    </div>
                    {loadingGoogleSpaces ? (
                      <div className="p-8 flex flex-col items-center text-zinc-500 gap-2">
                        <Loader2 className="animate-spin" size={24} />
                        <p className="text-xs">Loading Google Chat spaces...</p>
                      </div>
                    ) : googleChatSpaces.length === 0 ? (
                      <div className="p-8 text-center text-zinc-500 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 space-y-2">
                        <MessageCircle size={32} className="mx-auto text-zinc-400" />
                        <p className="text-sm font-semibold">No Google Chat spaces found</p>
                        <p className="text-xs">Create a new space above or join spaces in Google Chat.</p>
                      </div>
                    ) : (
                      <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                        {googleChatSpaces.map(space => (
                          <button
                            key={space.name}
                            type="button"
                            onClick={() => {
                              setSelectedGoogleSpace(space);
                              setShowGoogleMembers(false);
                              void fetchSpaceThread(googleChatToken, space.name);
                            }}
                            className="w-full p-3.5 flex items-center gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors text-left"
                          >
                            <div className="w-10 h-10 rounded-xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                              <Hash size={18} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-bold text-sm truncate text-zinc-900 dark:text-white">
                                {space.displayName || space.name}
                              </p>
                              <p className="text-[11px] text-zinc-500 truncate">
                                {space.spaceType || space.type || 'SPACE'}
                                {typeof space.membershipCount?.joinedDirectHumanUserCount === 'number'
                                  ? ` · ${space.membershipCount.joinedDirectHumanUserCount} members`
                                  : ''}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col">
                    {/* Space Header */}
                    <div className="p-3 bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedGoogleSpace(null);
                            setGoogleChatMessages([]);
                            setGoogleChatMembers([]);
                            setShowGoogleMembers(false);
                          }}
                          className="p-1.5 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-800"
                        >
                          <ArrowLeft size={16} />
                        </button>
                        <div className="min-w-0">
                          <h3 className="font-bold text-sm truncate">
                            {selectedGoogleSpace.displayName || selectedGoogleSpace.name}
                          </h3>
                          <p className="text-[10px] text-zinc-500 truncate">{selectedGoogleSpace.name}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowGoogleMembers(prev => !prev)}
                        className="px-2.5 py-1 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-[11px] font-semibold flex items-center gap-1"
                      >
                        <Users size={13} />
                        <span>Members ({googleChatMembers.length})</span>
                      </button>
                    </div>

                    {showGoogleMembers && (
                      <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 max-h-40 overflow-y-auto space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Space Members</p>
                        {googleChatMembers.length === 0 ? (
                          <p className="text-xs text-zinc-500">No member details available.</p>
                        ) : (
                          googleChatMembers.map(m => (
                            <div key={m.name} className="text-xs flex items-center justify-between">
                              <span className="font-medium truncate">
                                {m.member?.displayName || m.member?.name || m.name}
                              </span>
                              <span className="text-[10px] text-zinc-500">{m.role || m.state}</span>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {/* Messages Thread */}
                    <div className="p-3 space-y-3 max-h-[420px] overflow-y-auto bg-white dark:bg-zinc-950">
                      {loadingGoogleMessages ? (
                        <div className="py-10 flex flex-col items-center text-zinc-500 gap-2">
                          <Loader2 className="animate-spin" size={22} />
                          <p className="text-xs">Loading messages...</p>
                        </div>
                      ) : googleChatMessages.length === 0 ? (
                        <div className="py-10 text-center text-zinc-500 text-xs">
                          No messages in this space yet. Send the first message below.
                        </div>
                      ) : (
                        googleChatMessages.map(msg => {
                          const isEditing = editingMessageName === msg.name;
                          const bodyText = msg.text || msg.formattedText || '(Attachment or card message)';
                          return (
                            <div key={msg.name} className="p-3 rounded-xl border border-zinc-100 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/50 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                                  {msg.sender?.displayName || msg.sender?.name || 'Workspace Member'}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  {msg.createTime && (
                                    <span className="text-[10px] text-zinc-400">
                                      {new Date(msg.createTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMessageName(msg.name);
                                      setEditingMessageText(msg.text || '');
                                    }}
                                    className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                                    title="Edit message"
                                  >
                                    <Edit3 size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingChatMutation({
                                        type: 'delete_message',
                                        messageName: msg.name,
                                        previewText: bodyText,
                                      })
                                    }
                                    className="p-1 text-zinc-400 hover:text-red-500"
                                    title="Delete message"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </div>

                              {isEditing ? (
                                <div className="flex gap-2 pt-1">
                                  <input
                                    type="text"
                                    value={editingMessageText}
                                    onChange={e => setEditingMessageText(e.target.value)}
                                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 text-xs outline-none"
                                  />
                                  <button
                                    type="button"
                                    disabled={!editingMessageText.trim()}
                                    onClick={() =>
                                      setPendingChatMutation({
                                        type: 'edit_message',
                                        messageName: msg.name,
                                        originalText: bodyText,
                                        newText: editingMessageText.trim(),
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold disabled:opacity-50"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMessageName(null);
                                      setEditingMessageText('');
                                    }}
                                    className="px-2 py-1 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-xs"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <p className="text-sm text-zinc-700 dark:text-zinc-200 whitespace-pre-wrap break-words">
                                  {bodyText}
                                </p>
                              )}

                              {/* Reactions & Quick React */}
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                {(msg.emojiReactionSummaries || []).map((r, idx) => (
                                  <span
                                    key={`${msg.name}_rx_${idx}`}
                                    className="px-2 py-0.5 rounded-full bg-zinc-200/80 dark:bg-zinc-800 text-[11px] font-medium"
                                  >
                                    {r.emoji?.unicode || '👍'} {r.reactionCount || 1}
                                  </span>
                                ))}
                                {['👍', '❤️', '😂', '🔥'].map(emoji => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() =>
                                      setPendingChatMutation({
                                        type: 'add_reaction',
                                        messageName: msg.name,
                                        emoji,
                                        previewText: bodyText,
                                      })
                                    }
                                    className="px-1.5 py-0.5 rounded-full text-[11px] hover:bg-zinc-200 dark:hover:bg-zinc-800 opacity-70 hover:opacity-100 transition-opacity"
                                    title={`React with ${emoji}`}
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Composer */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!googleChatDraft.trim()) return;
                        setPendingChatMutation({
                          type: 'send_message',
                          spaceName: selectedGoogleSpace.name,
                          spaceLabel: selectedGoogleSpace.displayName || selectedGoogleSpace.name,
                          text: googleChatDraft.trim(),
                        });
                      }}
                      className="p-3 bg-zinc-50 dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={googleChatDraft}
                        onChange={e => setGoogleChatDraft(e.target.value)}
                        placeholder={`Message ${selectedGoogleSpace.displayName || 'Google Chat space'}...`}
                        className="flex-1 px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm outline-none focus:border-emerald-500"
                      />
                      <button
                        type="submit"
                        disabled={!googleChatDraft.trim()}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Send size={14} />
                        <span>Send</span>
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {conversations.filter(c => c.group).length === 0 ? (
              <div className="p-8 text-center text-zinc-500 flex flex-col items-center">
                <Users size={48} className="mb-4 text-zinc-300 dark:text-zinc-700" />
                <p>No group chats yet</p>
              </div>
            ) : (
              conversations.filter(c => c.group).map(c => {
                const link = `/messages/group/${c.group!.id}`;
                return (
                  <div key={c.group!.id} className="p-4 flex items-center gap-4 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors group">
                    <Link to={link} className="flex items-center gap-4 flex-1 min-w-0 privacy-blur-target privacy-dm-blur">
                      <div className="relative">
                        <img src={c.group!.avatarUrl || undefined} alt="" className="w-14 h-14 rounded-full bg-zinc-200 dark:bg-zinc-800 object-cover" />
                        <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-pink-600 flex items-center justify-center text-white border-2 border-white dark:border-zinc-950">
                          <Users size={12} />
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-bold truncate">{c.group!.name}</h3>
                        <p className="text-sm text-zinc-500 truncate flex items-center gap-1">
                          {c.lastMessage.fromUserId === currentUser.id ? 'You: ' : ''}
                          {c.lastMessage.content || (c.lastMessage.imageUrl ? '📷 Photo' : c.lastMessage.videoUrl ? '🎥 Video' : c.lastMessage.audioUrl ? '🎤 Voice' : '')}
                        </p>
                      </div>
                    </Link>
                    <button 
                      onClick={(e) => {
                        e.preventDefault();
                        import('../lib/db').then(({ joinVoiceChannel }) => {
                          joinVoiceChannel(c.group!.id, currentUser.id).catch(err => {
                            console.error("Failed to sync voice channel state:", err);
                          });
                          setCallData({ user: { id: c.group!.id, username: c.group!.name, avatarUrl: c.group!.avatarUrl } as any, type: 'voice' });
                          setIsCalling(true);
                        });
                      }}
                      className="p-3 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-xl text-pink-600 transition-all opacity-0 group-hover:opacity-100"
                    >
                      <Phone size={20} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Create Group Modal */}
      {showCreateGroup && (
        <div className="absolute inset-0 z-50 bg-white dark:bg-zinc-950 flex flex-col animate-in slide-in-from-bottom-8">
          <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <button onClick={() => setShowCreateGroup(false)} className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-full">
              <X size={24} />
            </button>
            <h2 className="font-bold">New Group</h2>
            <button 
              onClick={createGroup}
              disabled={!groupName.trim() || selectedFriends.length === 0}
              className="px-4 py-1.5 bg-pink-600 text-white rounded-full font-bold disabled:opacity-50"
            >
              Create
            </button>
          </div>
          
          <div className="p-4 space-y-4">
            <div>
              <label className="text-xs font-bold text-zinc-500 uppercase px-1">Group Name</label>
              <input 
                type="text" 
                value={groupName}
                onChange={e => setGroupName(e.target.value)}
                placeholder="Ex: The Squad"
                className="w-full mt-1 bg-zinc-100 dark:bg-zinc-900 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>
            
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" size={18} />
              <input 
                type="text" 
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search friends..."
                className="w-full bg-zinc-100 dark:bg-zinc-900 rounded-xl pl-11 pr-4 py-3 outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto px-4 divide-y divide-zinc-100 dark:divide-zinc-800">
            {friendsList
              .filter(f => f.username.toLowerCase().includes(searchQuery.toLowerCase()) || f.handle.toLowerCase().includes(searchQuery.toLowerCase()))
              .map(friend => (
              <div 
                key={friend.id} 
                onClick={() => toggleFriendSelection(friend.id)}
                className="py-3 flex items-center justify-between cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <img src={friend.avatarUrl || undefined} alt="" className="w-12 h-12 rounded-full bg-zinc-200 dark:bg-zinc-800 object-cover" />
                  <div>
                    <p className="font-bold flex items-center gap-1">
                      {friend.username}
                      {friend.isVerified && <HolographicBadge />}
                    </p>
                    <p className="text-xs text-zinc-500">@{friend.handle}</p>
                  </div>
                </div>
                <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${selectedFriends.includes(friend.id) ? 'bg-pink-600 border-pink-600 text-white' : 'border-zinc-300 dark:border-zinc-700'}`}>
                  {selectedFriends.includes(friend.id) && <Check size={14} />}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Support Modal */}
      {showSupportModal && (
        <div className="absolute inset-0 z-50 bg-white dark:bg-zinc-950 flex flex-col animate-in slide-in-from-bottom-8">
          <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <button onClick={() => setShowSupportModal(false)} className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-full">
              <X size={24} />
            </button>
            <h2 className="font-bold text-pink-600">Contact Support</h2>
            <div className="w-10" />
          </div>
          
          <div className="p-8 flex-1 flex flex-col items-center justify-center text-center max-w-md mx-auto">
            {supportSubmitted ? (
              <div className="space-y-4 animate-in zoom-in-95">
                <div className="w-20 h-20 bg-green-100 dark:bg-green-900/30 text-green-600 rounded-full flex items-center justify-center mx-auto">
                  <Check size={40} />
                </div>
                <h3 className="text-xl font-bold">Request Submitted!</h3>
                <p className="text-zinc-500 text-sm">Our staff will review your case. You'll receive a notification once it's resolved.</p>
              </div>
            ) : (
              <>
                <LifeBuoy size={64} className="text-pink-600 mb-6" />
                <h3 className="text-2xl font-black mb-2 uppercase tracking-tight">How can we help?</h3>
                <p className="text-zinc-500 text-sm mb-8 leading-relaxed">
                  Describe your issue or what you need support with. Be as detailed as possible so our moderators can help you faster.
                </p>
                
                <textarea 
                  value={supportReason}
                  onChange={e => setSupportReason(e.target.value)}
                  placeholder="Tell us what's wrong..."
                  className="w-full bg-zinc-100 dark:bg-zinc-900 rounded-2xl p-4 min-h-[140px] focus:ring-2 focus:ring-pink-500 outline-none resize-none mb-4 text-sm"
                />

                <div className="w-full mb-5 text-left">
                  <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-pink-500 cursor-pointer text-xs font-bold text-zinc-600 dark:text-zinc-300 transition-colors">
                    <Paperclip size={14} />
                    <span>{supportMediaUploading ? 'Uploading attachment...' : supportMediaUrl ? 'Replace Image / Video' : 'Attach Screenshot or Video (Optional)'}</span>
                    <input type="file" accept="image/*,video/*" onChange={handleSupportMediaUpload} className="hidden" disabled={supportMediaUploading} />
                  </label>
                  {supportMediaError && <p className="text-xs text-red-500 mt-1">{supportMediaError}</p>}
                  {supportMediaUrl && (
                    <div className="mt-2 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-black">
                      {supportMediaType === 'video' ? (
                        <video src={supportMediaUrl} controls playsInline className="w-full max-h-40 object-contain" />
                      ) : (
                        <img src={supportMediaUrl} alt="Support attachment" className="w-full max-h-40 object-contain" />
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
                  onClick={submitSupport}
                  disabled={!supportReason.trim() || supportMediaUploading}
                  className="w-full py-4 bg-pink-600 hover:bg-pink-700 text-white font-bold rounded-2xl shadow-xl shadow-pink-600/20 transition-all disabled:opacity-50 active:scale-95"
                >
                  Send Support Request
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Diagnostics Modal */}
      {showDiagnostics && (
        <div className="absolute inset-0 z-[60] bg-white dark:bg-zinc-950 flex flex-col animate-in fade-in zoom-in-95 duration-200">
          <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between sticky top-0 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <Activity size={20} className="text-emerald-500" />
              <h2 className="font-bold">System Diagnostics</h2>
            </div>
            <button onClick={() => setShowDiagnostics(false)} className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-full">
              <X size={24} />
            </button>
          </div>
          
          <div className="p-8 flex-1 overflow-y-auto">
            <div className="max-w-md mx-auto space-y-6">
              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-emerald-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Server size={32} className="text-emerald-500" />
                </div>
                <h3 className="text-xl font-black uppercase tracking-tight">Backend Connectivity</h3>
                <p className="text-sm text-zinc-500 mt-1">Verifying cloud infrastructure and API services.</p>
              </div>

              {isCheckingHealth ? (
                <div className="flex flex-col items-center py-12">
                  <Activity size={40} className="text-emerald-500 animate-pulse mb-4" />
                  <p className="text-sm font-bold text-zinc-400">Running health checks...</p>
                </div>
              ) : diagnosticsStatus ? (
                <div className="space-y-3">
                  {diagnosticsStatus.isStaticHost && (
                    <div className="p-3.5 rounded-2xl bg-pink-500/10 border border-pink-500/20 text-pink-600 dark:text-pink-400 mb-2">
                      <div className="flex items-center gap-2 font-bold text-xs">
                        <Check size={16} className="text-pink-500" />
                        <span>Hosting: GitHub Pages (Static Client Mode)</span>
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                        All videos, likes, chat messages, and Cloudinary uploads communicate directly with Firebase & Cloudinary from your browser.
                      </p>
                    </div>
                  )}

                  <HealthItem 
                    icon={<Database size={18} />} 
                    label="Firebase Infrastructure" 
                    status={diagnosticsStatus.firebase} 
                    desc="Cloud Firestore & Auth"
                  />
                  <HealthItem 
                    icon={<Server size={18} />} 
                    label={diagnosticsStatus.isStaticHost ? "Node Server (Not needed on GitHub Pages)" : "Core Backend"} 
                    status={diagnosticsStatus.backend || diagnosticsStatus.isStaticHost} 
                    desc={diagnosticsStatus.isStaticHost ? "Static client architecture active" : "Node.js Server & /api routes"}
                  />
                  <HealthItem 
                    icon={<Sparkles size={18} />} 
                    label="AI Services (Gemini)" 
                    status={diagnosticsStatus.aiChat && diagnosticsStatus.aiSearch} 
                    desc="Chat & Smart Search"
                  />
                  <HealthItem 
                    icon={<Youtube size={18} />} 
                    label="Media Streaming" 
                    status={true} 
                    desc="Direct Embed & Cloudinary Active"
                  />

                  <div className="mt-8 p-4 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Latency</span>
                      <span className="text-xs font-mono font-bold text-emerald-500">{diagnosticsStatus.latency}ms</span>
                    </div>
                    <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-emerald-500 transition-all duration-1000" 
                        style={{ width: `${Math.max(5, 100 - (diagnosticsStatus.latency / 10))}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-6 flex items-start gap-3 p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
                    <ShieldAlert size={20} className="shrink-0" />
                    <p className="text-xs leading-relaxed">
                      <strong>Host Note:</strong> You are hosted on GitHub Pages. Firebase database, Cloudinary media, and YouTube feeds run completely serverless in your browser!
                    </p>
                  </div>
                </div>
              ) : null}

              <button 
                onClick={async () => {
                  setIsCheckingHealth(true);
                  const status = await checkSystemHealth();
                  setDiagnosticsStatus(status);
                  setIsCheckingHealth(false);
                }}
                className="w-full py-4 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 font-bold rounded-2xl transition-all active:scale-95 mt-4"
              >
                Refresh Check
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for Google Chat Mutating/Destructive Actions */}
      {pendingChatMutation && (
        <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
              {pendingChatMutation.type === 'delete_message'
                ? 'Delete Google Chat Message?'
                : pendingChatMutation.type === 'edit_message'
                ? 'Update Google Chat Message?'
                : pendingChatMutation.type === 'create_space'
                ? 'Create Google Chat Space?'
                : pendingChatMutation.type === 'add_reaction'
                ? 'Add Google Chat Reaction?'
                : 'Send Google Chat Message?'}
            </h3>
            <div className="text-sm text-zinc-600 dark:text-zinc-300 space-y-2">
              {pendingChatMutation.type === 'create_space' && (
                <p>
                  Create a new Google Chat space named <strong>"{pendingChatMutation.displayName}"</strong>?
                </p>
              )}
              {pendingChatMutation.type === 'send_message' && (
                <>
                  <p>
                    Post this message to <strong>{pendingChatMutation.spaceLabel}</strong>?
                  </p>
                  <div className="p-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs break-words">
                    "{pendingChatMutation.text}"
                  </div>
                </>
              )}
              {pendingChatMutation.type === 'edit_message' && (
                <>
                  <p>Update this message in Google Chat?</p>
                  <div className="p-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs space-y-1 break-words">
                    <p className="text-zinc-500">Original: "{pendingChatMutation.originalText}"</p>
                    <p className="font-semibold">New: "{pendingChatMutation.newText}"</p>
                  </div>
                </>
              )}
              {pendingChatMutation.type === 'delete_message' && (
                <>
                  <p className="text-red-600 dark:text-red-400 font-medium">
                    This will permanently delete the message from Google Chat. This action cannot be undone.
                  </p>
                  <div className="p-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs break-words">
                    "{pendingChatMutation.previewText}"
                  </div>
                </>
              )}
              {pendingChatMutation.type === 'add_reaction' && (
                <>
                  <p>
                    Add reaction <strong>{pendingChatMutation.emoji}</strong> to this Google Chat message?
                  </p>
                  <div className="p-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs break-words">
                    "{pendingChatMutation.previewText}"
                  </div>
                </>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={executingChatMutation}
                onClick={() => setPendingChatMutation(null)}
                className="px-4 py-2 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-bold hover:bg-zinc-300 dark:hover:bg-zinc-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={executingChatMutation}
                onClick={handleConfirmChatMutation}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 ${
                  pendingChatMutation.type === 'delete_message'
                    ? 'bg-red-600 hover:bg-red-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                } disabled:opacity-60`}
              >
                {executingChatMutation && <Loader2 size={14} className="animate-spin" />}
                <span>
                  {pendingChatMutation.type === 'delete_message' ? 'Delete' : 'Confirm'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HealthItem({ icon, label, status, desc }: { icon: React.ReactNode, label: string, status: boolean, desc: string }) {
  return (
    <div className="flex items-center gap-4 p-4 rounded-2xl border border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${status ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'}`}>
        {icon}
      </div>
      <div className="flex-1">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-sm">{label}</h4>
          {status ? (
            <span className="flex items-center gap-1 text-[10px] font-black uppercase text-emerald-500">
              <Check size={12} strokeWidth={4} /> Operational
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[10px] font-black uppercase text-red-500">
              <X size={12} strokeWidth={4} /> Offline
            </span>
          )}
        </div>
        <p className="text-[10px] text-zinc-500 font-medium">{desc}</p>
      </div>
    </div>
  );
}
