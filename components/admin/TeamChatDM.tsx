'use client'

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  MessageCircle,
  Search,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Database } from '@/types/database'
import TeamChatAvatar from '@/components/admin/TeamChatAvatar'

type AdminRole = 'owner' | 'staff'
type TeamMember = {
  id: string
  full_name: string | null
  admin_role: AdminRole
}
type DirectMessage = Database['public']['Tables']['direct_messages']['Row']
type MessagePreview = Pick<DirectMessage, 'sender_id' | 'body' | 'created_at'>
type ChatToast = {
  id: string
  senderId: string
  senderName: string
  preview: string
}

const MUTED_STORAGE_KEY = 'butterfly-admin-team-chat-muted'
const ADMIN_TITLE_PREFIX = /^\(\d+\)\s*/
const mutedSubscribers = new Set<() => void>()
let mutedSnapshot = true
let mutedSnapshotInitialized = false
const notificationPermissionSubscribers = new Set<() => void>()

function getNotificationPermissionSnapshot(): NotificationPermission | 'unsupported' {
  return typeof window !== 'undefined' && 'Notification' in window
    ? Notification.permission
    : 'unsupported'
}

function subscribeToNotificationPermission(listener: () => void) {
  notificationPermissionSubscribers.add(listener)
  return () => notificationPermissionSubscribers.delete(listener)
}

function notifyNotificationPermissionChanged() {
  for (const subscriber of notificationPermissionSubscribers) subscriber()
}

function getMutedSnapshot() {
  if (!mutedSnapshotInitialized && typeof window !== 'undefined') {
    try {
      mutedSnapshot = window.localStorage.getItem(MUTED_STORAGE_KEY) === 'true'
    } catch (storageError) {
      console.error('Team chat sound preference could not be loaded:', storageError)
    }
    mutedSnapshotInitialized = true
  }
  return mutedSnapshot
}

function subscribeToMutedPreference(listener: () => void) {
  mutedSubscribers.add(listener)
  function onStorage(event: StorageEvent) {
    if (event.key !== MUTED_STORAGE_KEY) return
    mutedSnapshot = event.newValue === 'true'
    for (const subscriber of mutedSubscribers) subscriber()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    mutedSubscribers.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

function saveMutedPreference(muted: boolean) {
  mutedSnapshot = muted
  mutedSnapshotInitialized = true
  try {
    window.localStorage.setItem(MUTED_STORAGE_KEY, String(muted))
  } catch (storageError) {
    console.error('Team chat sound preference could not be saved:', storageError)
  }
  for (const subscriber of mutedSubscribers) subscriber()
}

function isDirectMessage(value: unknown): value is DirectMessage {
  if (typeof value !== 'object' || value === null) return false
  const message = value as Record<string, unknown>
  return (
    typeof message.id === 'string' &&
    typeof message.sender_id === 'string' &&
    typeof message.recipient_id === 'string' &&
    typeof message.sender_name === 'string' &&
    typeof message.body === 'string' &&
    typeof message.created_at === 'string' &&
    (typeof message.read_at === 'string' || message.read_at === null)
  )
}

function displayName(member: TeamMember) {
  return member.full_name?.trim() || (member.admin_role === 'owner' ? 'Owner' : 'Staff')
}

function roleLabel(role: AdminRole) {
  return role === 'owner' ? 'Owner' : 'Staff'
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value))
}

function TeamChatButterfly({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      className={className}
    >
      <path d="M9.2 9.2C7.8 5.2 4.1 2.4 2.1 3.5.2 4.6 1.6 8.5 4 9.8c1.4.7 3 .6 5.2.1Z" fill="#C9A24A" />
      <path d="M9.1 10.1c-3.1-.1-5.8.8-6.1 3.1-.3 2 2.5 3.3 4.3 2.1 1.1-.8 1.7-2.7 1.8-5.2Z" fill="#C9A24A" />
      <path d="M10.8 9.2c1.4-4 5.1-6.8 7.1-5.7 1.9 1.1.5 5-1.9 6.3-1.4.7-3 .6-5.2.1Z" fill="#C9A24A" />
      <path d="M10.9 10.1c3.1-.1 5.8.8 6.1 3.1.3 2-2.5 3.3-4.3 2.1-1.1-.8-1.7-2.7-1.8-5.2Z" fill="#C9A24A" />
      <path d="M10 7.5v7" stroke="#C9A24A" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function chatDateKey(value: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(value))
}

function formatDaySeparator(value: string) {
  const todayKey = chatDateKey(new Date().toISOString())
  const yesterdayKey = chatDateKey(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
  const messageKey = chatDateKey(value)
  if (messageKey === todayKey) return 'Today'
  if (messageKey === yesterdayKey) return 'Yesterday'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}

export default function TeamChatDM({ avatarUrls }: { avatarUrls: Record<string, string> }) {
  const supabase = useMemo(() => createClient(), [])
  const [userId, setUserId] = useState<string | null>(null)
  const [members, setMembers] = useState<TeamMember[]>([])
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({})
  const [lastMessages, setLastMessages] = useState<Record<string, MessagePreview>>({})
  const [onlineMemberIds, setOnlineMemberIds] = useState<Set<string>>(() => new Set())
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null)
  const [messages, setMessages] = useState<DirectMessage[]>([])
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState('')
  const [newMessagesCount, setNewMessagesCount] = useState(0)
  const [panelOpen, setPanelOpenState] = useState(false)
  const [loadingMembers, setLoadingMembers] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const muted = useSyncExternalStore(subscribeToMutedPreference, getMutedSnapshot, () => true)
  const desktopPermission = useSyncExternalStore(
    subscribeToNotificationPermission,
    getNotificationPermissionSnapshot,
    () => 'default',
  )
  const [toasts, setToasts] = useState<ChatToast[]>([])
  const [pulseLauncher, setPulseLauncher] = useState(false)
  const selectedMemberIdRef = useRef<string | null>(null)
  const selectedMemberRef = useRef<TeamMember | null>(null)
  const panelOpenRef = useRef(false)
  const membersRef = useRef<TeamMember[]>([])
  const mutedRef = useRef(true)
  const audioContextRef = useRef<AudioContext | null>(null)
  const hasInteractedRef = useRef(false)
  const isAtBottomRef = useRef(true)
  const shouldAutoScrollRef = useRef(true)
  const initialConversationScrollRef = useRef(false)
  const needsReadRef = useRef(false)
  const messageListRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const launcherRef = useRef<HTMLButtonElement>(null)
  const toastTimersRef = useRef(new Map<string, number>())
  const toastSequenceRef = useRef(0)
  const pulseTimerRef = useRef<number | null>(null)
  const unreadTotalRef = useRef(0)
  const titleBaseRef = useRef('')
  const syncTitleRef = useRef<() => void>(() => {})

  const unreadTotal = Object.values(unreadCounts).reduce((total, count) => total + count, 0)
  const filteredMembers = members
    .filter((member) => {
      const query = search.trim().toLowerCase()
      return !query || `${displayName(member)} ${member.admin_role}`.toLowerCase().includes(query)
    })
    .sort((left, right) => {
      const leftTime = lastMessages[left.id] ? Date.parse(lastMessages[left.id].created_at) : 0
      const rightTime = lastMessages[right.id] ? Date.parse(lastMessages[right.id].created_at) : 0
      return rightTime - leftTime || displayName(left).localeCompare(displayName(right))
    })

  const setPanelOpen = useCallback((open: boolean) => {
    panelOpenRef.current = open
    setPanelOpenState(open)
  }, [])

  const setCurrentMember = useCallback((member: TeamMember | null) => {
    selectedMemberRef.current = member
    selectedMemberIdRef.current = member?.id ?? null
    setSelectedMember(member)
  }, [])

  const setUnreadCount = useCallback((memberId: string, count: number) => {
    setUnreadCounts((current) => ({ ...current, [memberId]: count }))
  }, [])

  const setLastPreview = useCallback((memberId: string, preview: MessagePreview) => {
    setLastMessages((current) => ({ ...current, [memberId]: preview }))
  }, [])

  const appendMessage = useCallback((message: DirectMessage, followNewest = true) => {
    if (followNewest) {
      shouldAutoScrollRef.current = true
      setNewMessagesCount(0)
    } else {
      setNewMessagesCount((count) => count + 1)
    }
    setMessages((current) => current.some((existing) => existing.id === message.id)
      ? current
      : [...current, message].sort((left, right) =>
          Date.parse(left.created_at) - Date.parse(right.created_at))
    )
  }, [])

  const dismissToast = useCallback((toastId: string) => {
    const timer = toastTimersRef.current.get(toastId)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      toastTimersRef.current.delete(toastId)
    }
    setToasts((current) => current.filter((toast) => toast.id !== toastId))
  }, [])

  const addToast = useCallback((senderId: string, senderName: string, preview: string) => {
    const id = `team-chat-toast-${++toastSequenceRef.current}`
    setToasts((current) => [...current, { id, senderId, senderName, preview }].slice(-3))
    const timer = window.setTimeout(() => {
      toastTimersRef.current.delete(id)
      setToasts((current) => current.filter((toast) => toast.id !== id))
    }, 6000)
    toastTimersRef.current.set(id, timer)
  }, [])

  const showLauncherPulse = useCallback(() => {
    setPulseLauncher(true)
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current)
    pulseTimerRef.current = window.setTimeout(() => {
      setPulseLauncher(false)
      pulseTimerRef.current = null
    }, 5000)
  }, [])

  const playNotificationSound = useCallback(() => {
    if (!hasInteractedRef.current || mutedRef.current) return
    const context = audioContextRef.current
    if (!context) return

    const play = () => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const start = context.currentTime
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(660, start)
      oscillator.frequency.exponentialRampToValueAtTime(880, start + 0.12)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.035, start + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(start)
      oscillator.stop(start + 0.23)
    }

    if (context.state === 'suspended') {
      void context.resume().then(play).catch((audioError: unknown) => {
        console.error('Team chat notification sound could not start:', audioError)
      })
    } else {
      play()
    }
  }, [])

  useEffect(() => {
    let active = true

    async function initialize() {
      try {
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError) throw authError
        if (!user) throw new Error('Sign in with an active owner or staff account to use team chat.')
        if (!active) return
        setUserId(user.id)

        const [membersResult, unreadResult, recentMessagesResult] = await Promise.all([
          supabase
            .from('profiles')
            .select('id, full_name, admin_role')
            .eq('is_admin', true)
            .eq('is_active', true)
            .or('admin_role.in.(owner,staff),admin_role.is.null')
            .neq('id', user.id)
            .order('full_name', { ascending: true }),
          supabase
            .from('direct_messages')
            .select('sender_id')
            .eq('recipient_id', user.id)
            .is('read_at', null),
          supabase
            .from('direct_messages')
            .select('sender_id, recipient_id, body, created_at')
            .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
            .order('created_at', { ascending: false })
            .limit(500),
        ])
        if (membersResult.error) throw membersResult.error
        if (unreadResult.error) throw unreadResult.error
        if (recentMessagesResult.error) throw recentMessagesResult.error
        if (!active) return

        const teamMembers: TeamMember[] = (membersResult.data ?? []).flatMap((profile) => {
          if (profile.admin_role === 'owner' || profile.admin_role === 'staff') {
            return [{ ...profile, admin_role: profile.admin_role }]
          }
          if (profile.admin_role === null) return [{ ...profile, admin_role: 'owner' }]
          return []
        })
        const counts: Record<string, number> = {}
        for (const message of unreadResult.data ?? []) {
          counts[message.sender_id] = (counts[message.sender_id] ?? 0) + 1
        }
        const previews: Record<string, MessagePreview> = {}
        for (const message of recentMessagesResult.data ?? []) {
          const peerId = message.sender_id === user.id ? message.recipient_id : message.sender_id
          if (!previews[peerId]) previews[peerId] = message
        }
        membersRef.current = teamMembers
        setMembers(teamMembers)
        setUnreadCounts(counts)
        setLastMessages(previews)
      } catch (loadError) {
        if (active) {
          console.error('Team chat initialization failed:', loadError)
          setError(loadError instanceof Error ? loadError.message : 'Could not load team chat.')
        }
      } finally {
        if (active) setLoadingMembers(false)
      }
    }

    void initialize()
    return () => {
      active = false
    }
  }, [supabase])

  useEffect(() => {
    membersRef.current = members
  }, [members])

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  useEffect(() => {
    function unlockAudio() {
      hasInteractedRef.current = true
      if (!audioContextRef.current && 'AudioContext' in window) {
        try {
          audioContextRef.current = new AudioContext()
        } catch (audioError) {
          console.error('Team chat notification audio is unavailable:', audioError)
          return
        }
      }
      if (audioContextRef.current?.state === 'suspended') {
        void audioContextRef.current.resume().catch((audioError: unknown) => {
          console.error('Team chat notification audio could not be unlocked:', audioError)
        })
      }
    }

    document.addEventListener('pointerdown', unlockAudio, { once: true })
    document.addEventListener('keydown', unlockAudio, { once: true })
    return () => {
      document.removeEventListener('pointerdown', unlockAudio)
      document.removeEventListener('keydown', unlockAudio)
    }
  }, [])

  useEffect(() => {
    const toastTimers = toastTimersRef.current
    return () => {
      for (const timer of toastTimers.values()) window.clearTimeout(timer)
      toastTimers.clear()
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current)
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        void audioContextRef.current.close().catch((audioError: unknown) => {
          console.error('Team chat notification audio could not close:', audioError)
        })
      }
    }
  }, [])

  const markIncomingRead = useCallback(async (senderId: string) => {
    if (!userId) return
    const readAt = new Date().toISOString()
    const { error: updateError } = await supabase
      .from('direct_messages')
      .update({ read_at: readAt })
      .eq('sender_id', senderId)
      .eq('recipient_id', userId)
      .is('read_at', null)

    if (updateError) {
      console.error('Team chat mark-read failed:', updateError)
      setError('Messages could not be marked as read. Please try again.')
      return
    }

    setUnreadCount(senderId, 0)
    setMessages((current) => current.map((message) =>
      message.sender_id === senderId && message.recipient_id === userId && message.read_at === null
        ? { ...message, read_at: readAt }
        : message
    ))
  }, [supabase, userId, setUnreadCount])

  const openConversation = useCallback(async (member: TeamMember) => {
    if (!userId) return
    setCurrentMember(member)
    setPanelOpen(true)
    setMessages([])
    setNewMessagesCount(0)
    isAtBottomRef.current = true
    shouldAutoScrollRef.current = true
    initialConversationScrollRef.current = true
    needsReadRef.current = false
    setUnreadCount(member.id, 0)
    setLoadingMessages(true)
    setError('')

    const pairFilter = [
      `and(sender_id.eq.${userId},recipient_id.eq.${member.id})`,
      `and(sender_id.eq.${member.id},recipient_id.eq.${userId})`,
    ].join(',')

    try {
      const { data, error: loadError } = await supabase
        .from('direct_messages')
        .select('*')
        .or(pairFilter)
        .order('created_at', { ascending: false })
        .limit(100)
      if (loadError) throw loadError
      if (selectedMemberIdRef.current !== member.id) return

      const latestMessages = [...(data ?? [])].reverse()
      shouldAutoScrollRef.current = true
      setMessages((current) => {
        const merged = new Map(latestMessages.map((message) => [message.id, message]))
        for (const message of current) {
          if (
            (message.sender_id === userId && message.recipient_id === member.id) ||
            (message.sender_id === member.id && message.recipient_id === userId)
          ) {
            merged.set(message.id, message)
          }
        }
        return [...merged.values()].sort((left, right) =>
          Date.parse(left.created_at) - Date.parse(right.created_at))
      })

      if (data?.[0]) {
        setLastPreview(member.id, data[0])
      }

      const readAt = new Date().toISOString()
      const { error: readError } = await supabase
        .from('direct_messages')
        .update({ read_at: readAt })
        .eq('sender_id', member.id)
        .eq('recipient_id', userId)
        .is('read_at', null)
      if (readError) throw readError
      if (selectedMemberIdRef.current !== member.id) return
      needsReadRef.current = false
      setMessages((current) => current.map((message) =>
        message.sender_id === member.id && message.recipient_id === userId && message.read_at === null
          ? { ...message, read_at: readAt }
          : message
      ))
    } catch (loadError) {
      if (selectedMemberIdRef.current === member.id) {
        console.error('Team chat conversation load failed:', loadError)
        setError(loadError instanceof Error ? loadError.message : 'Could not load this conversation.')
      }
    } finally {
      if (selectedMemberIdRef.current === member.id) {
        setLoadingMessages(false)
        inputRef.current?.focus()
      }
    }
  }, [supabase, userId, setCurrentMember, setPanelOpen, setUnreadCount, setLastPreview])

  useEffect(() => {
    if (!userId || loadingMembers) return
    let active = true
    const presenceChannels = new Map<string, ReturnType<typeof supabase.channel>>()
    const onlineIds = new Set<string>()
    const presenceIds = Array.from(new Set([userId, ...members.map((member) => member.id)]))

    for (const personId of presenceIds) {
      const channel = supabase
        .channel(`team-chat-presence:${personId}`, { config: { presence: { key: personId } } })
        .on('presence', { event: 'sync' }, () => {
          if (!active) return
          if (Object.keys(channel.presenceState()).length > 0) onlineIds.add(personId)
          else onlineIds.delete(personId)
          setOnlineMemberIds(new Set(onlineIds))
        })
        .on('presence', { event: 'join' }, () => {
          if (!active) return
          if (Object.keys(channel.presenceState()).length > 0) onlineIds.add(personId)
          else onlineIds.delete(personId)
          setOnlineMemberIds(new Set(onlineIds))
        })
        .on('presence', { event: 'leave' }, () => {
          if (!active) return
          if (Object.keys(channel.presenceState()).length > 0) onlineIds.add(personId)
          else onlineIds.delete(personId)
          setOnlineMemberIds(new Set(onlineIds))
        })
        .subscribe(async (status, subscriptionError) => {
          if (!active) return
          if (status === 'SUBSCRIBED' && personId === userId) {
            try {
              const trackStatus = await channel.track({ online_at: new Date().toISOString() })
              if (trackStatus !== 'ok') {
                console.error('Team chat presence could not be published:', trackStatus)
              }
            } catch (trackError) {
              console.error('Team chat presence could not be published:', trackError)
            }
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            console.error('Team chat presence subscription failed:', subscriptionError)
          }
        })
      presenceChannels.set(personId, channel)
    }

    return () => {
      active = false
      for (const channel of presenceChannels.values()) void supabase.removeChannel(channel)
    }
  }, [supabase, userId, loadingMembers, members])

  const refreshUnreadCounts = useCallback(async () => {
    if (!userId) return
    const { data, error: unreadError } = await supabase
      .from('direct_messages')
      .select('sender_id')
      .eq('recipient_id', userId)
      .is('read_at', null)

    if (unreadError) {
      console.error('Team chat unread count refresh failed:', unreadError)
      setError('Unread messages could not be refreshed.')
      return
    }

    const counts: Record<string, number> = {}
    for (const message of data ?? []) {
      counts[message.sender_id] = (counts[message.sender_id] ?? 0) + 1
    }
    setUnreadCounts(counts)
  }, [supabase, userId])

  const refreshAfterRealtimeRecovery = useCallback(async () => {
    const member = panelOpenRef.current ? selectedMemberRef.current : null
    if (member) await openConversation(member)
    await refreshUnreadCounts()
  }, [openConversation, refreshUnreadCounts])

  useEffect(() => {
    if (!userId) return
    let active = true
    let channel: ReturnType<typeof supabase.channel> | null = null
    let retryTimer: number | null = null
    let retryDelayMs = 2000

    function removeRealtimeChannel(channelToRemove: ReturnType<typeof supabase.channel>) {
      void supabase.removeChannel(channelToRemove).then((status) => {
        if (status !== 'ok') {
          console.error('Team chat Realtime channel cleanup failed:', status)
        }
      }).catch((removeError: unknown) => {
        console.error('Team chat Realtime channel cleanup failed:', removeError)
      })
    }

    function scheduleResubscribe(reason: unknown) {
      if (!active || retryTimer !== null) return

      console.error('Team chat Realtime connection failed; retrying.', reason)
      const failedChannel = channel
      channel = null
      if (failedChannel) removeRealtimeChannel(failedChannel)

      const delay = retryDelayMs
      retryDelayMs = Math.min(retryDelayMs * 2, 30000)
      retryTimer = window.setTimeout(() => {
        retryTimer = null
        void subscribe()
      }, delay)
    }

    async function subscribe() {
      if (!active || channel) return

      try {
        await supabase.realtime.setAuth()
        if (!active) return
        const nextChannel = supabase
          .channel(`team-chat:${userId}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'direct_messages',
              filter: `recipient_id=eq.${userId}`,
            },
            (payload) => {
              if (!active || !isDirectMessage(payload.new)) return
              const incoming = payload.new
              if (incoming.recipient_id !== userId) return

              const member = membersRef.current.find(({ id }) => id === incoming.sender_id)
              const senderName = member ? displayName(member) : incoming.sender_name
              setLastPreview(incoming.sender_id, incoming)

              const chatIsVisible = (
                panelOpenRef.current &&
                selectedMemberIdRef.current === incoming.sender_id &&
                document.visibilityState === 'visible'
              )
              if (chatIsVisible) {
                const followNewest = isAtBottomRef.current
                appendMessage(incoming, followNewest)
                if (followNewest) {
                  void markIncomingRead(incoming.sender_id)
                } else {
                  needsReadRef.current = true
                }
                return
              }

              if (selectedMemberIdRef.current === incoming.sender_id) {
                appendMessage(incoming)
              }
              setUnreadCounts((current) => ({
                ...current,
                [incoming.sender_id]: (current[incoming.sender_id] ?? 0) + 1,
              }))
              addToast(incoming.sender_id, senderName, incoming.body)
              playNotificationSound()
              if (!panelOpenRef.current) showLauncherPulse()

              if (
                document.visibilityState === 'hidden' &&
                typeof Notification !== 'undefined' &&
                Notification.permission === 'granted'
              ) {
                const notification = new Notification(senderName, {
                  body: incoming.body,
                  icon: '/images/logo1.png',
                  tag: `team-chat-${incoming.sender_id}`,
                })
                notification.onclick = () => {
                  window.focus()
                  const target = membersRef.current.find(({ id }) => id === incoming.sender_id)
                  if (target) void openConversation(target)
                }
              }
            },
          )
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'direct_messages',
              filter: `sender_id=eq.${userId}`,
            },
            (payload) => {
              if (!active || !isDirectMessage(payload.new)) return
              const updatedMessage = payload.new
              setMessages((current) => current.map((message) =>
                message.id === updatedMessage.id ? updatedMessage : message
              ))
            },
          )
          channel = nextChannel
          nextChannel.subscribe((status, subscriptionError) => {
            if (!active || channel !== nextChannel) return
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              scheduleResubscribe(subscriptionError ?? new Error(`Realtime channel status: ${status}`))
            } else if (status === 'SUBSCRIBED') {
              retryDelayMs = 2000
              void refreshAfterRealtimeRecovery()
            }
          })
      } catch (subscriptionError) {
        scheduleResubscribe(subscriptionError)
      }
    }

    void subscribe()
    return () => {
      active = false
      if (retryTimer !== null) window.clearTimeout(retryTimer)
      const channelToRemove = channel
      channel = null
      if (channelToRemove) removeRealtimeChannel(channelToRemove)
    }
  }, [
    supabase,
    userId,
    appendMessage,
    markIncomingRead,
    setLastPreview,
    addToast,
    playNotificationSound,
    showLauncherPulse,
    openConversation,
    refreshUnreadCounts,
    refreshAfterRealtimeRecovery,
  ])

  useLayoutEffect(() => {
    if (!selectedMember || !panelOpen) return
    if (loadingMessages) return
    if (!shouldAutoScrollRef.current) return
    const messageList = messageListRef.current
    if (!messageList) return
    const initialConversationScroll = initialConversationScrollRef.current
    messageList.scrollTo({
      top: messageList.scrollHeight,
      behavior: initialConversationScroll || window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    })
    initialConversationScrollRef.current = false
    shouldAutoScrollRef.current = false
  }, [messages, selectedMember, panelOpen, loadingMessages])

  useEffect(() => {
    if (!panelOpen) return

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setPanelOpen(false)
        launcherRef.current?.focus()
      }
    }

    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [panelOpen, setPanelOpen])

  useEffect(() => {
    if (!panelOpen) return

    function closeOnOutsidePointer(event: PointerEvent) {
      if (!(event.target instanceof Node)) return
      if (panelRef.current?.contains(event.target) || launcherRef.current?.contains(event.target)) return
      setPanelOpen(false)
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    return () => document.removeEventListener('pointerdown', closeOnOutsidePointer)
  }, [panelOpen, setPanelOpen])

  useEffect(() => {
    function onTabVisible() {
      if (document.visibilityState === 'visible') void refreshAfterRealtimeRecovery()
      syncTitleRef.current()
    }

    function onBrowserOnline() {
      void refreshAfterRealtimeRecovery()
    }

    document.addEventListener('visibilitychange', onTabVisible)
    window.addEventListener('online', onBrowserOnline)
    return () => {
      document.removeEventListener('visibilitychange', onTabVisible)
      window.removeEventListener('online', onBrowserOnline)
    }
  }, [refreshAfterRealtimeRecovery])

  useEffect(() => {
    unreadTotalRef.current = unreadTotal
    syncTitleRef.current()
  }, [unreadTotal])

  useEffect(() => {
    const titleElement = document.querySelector('title')
    titleBaseRef.current = document.title.replace(ADMIN_TITLE_PREFIX, '')

    function syncTitle() {
      const currentBase = document.title.replace(ADMIN_TITLE_PREFIX, '')
      if (currentBase) titleBaseRef.current = currentBase
      const base = titleBaseRef.current || 'Butterfly Fresh Ride Admin'
      const nextTitle = unreadTotalRef.current > 0
        ? `(${unreadTotalRef.current}) ${base}`
        : base
      if (document.title !== nextTitle) document.title = nextTitle
    }

    syncTitleRef.current = syncTitle
    const observer = new MutationObserver(syncTitle)
    if (titleElement) {
      observer.observe(titleElement, { childList: true, characterData: true, subtree: true })
    }
    return () => {
      observer.disconnect()
      syncTitleRef.current = () => {}
      document.title = titleBaseRef.current || document.title.replace(ADMIN_TITLE_PREFIX, '')
    }
  }, [])

  function closeConversation() {
    setCurrentMember(null)
    setMessages([])
    setDraft('')
    setNewMessagesCount(0)
    needsReadRef.current = false
    if (inputRef.current) {
      inputRef.current.style.height = '44px'
      inputRef.current.style.overflowY = 'hidden'
    }
  }

  function closePanel() {
    setPanelOpen(false)
  }

  function togglePanel() {
    if (panelOpenRef.current) {
      closePanel()
      return
    }
    setPanelOpen(true)
    const member = selectedMemberRef.current
    if (member) void openConversation(member)
  }

  function toggleMuted() {
    const nextMuted = !muted
    mutedRef.current = nextMuted
    saveMutedPreference(nextMuted)
  }

  async function enableDesktopNotifications() {
    if (!('Notification' in window)) {
      return
    }
    try {
      await Notification.requestPermission()
      notifyNotificationPermissionChanged()
    } catch (permissionError) {
      console.error('Desktop notification permission request failed:', permissionError)
    }
  }

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = draft.trim()
    if (!body || body.length > 1000 || !userId || !selectedMember || sending) return

    setSending(true)
    setError('')
    try {
      const { data, error: sendError } = await supabase
        .from('direct_messages')
        .insert({ recipient_id: selectedMember.id, body })
        .select('*')
        .single()
      if (sendError) throw sendError
      appendMessage(data)
      setLastPreview(selectedMember.id, data)
      setDraft('')
      if (inputRef.current) {
        inputRef.current.style.height = '44px'
        inputRef.current.style.overflowY = 'hidden'
      }
      inputRef.current?.focus()
    } catch (sendError) {
      console.error('Team chat message send failed:', sendError)
      setError(sendError instanceof Error ? sendError.message : 'Message could not be sent.')
    } finally {
      setSending(false)
    }
  }

  function openToast(toast: ChatToast) {
    dismissToast(toast.id)
    const member = membersRef.current.find(({ id }) => id === toast.senderId)
    if (member) {
      void openConversation(member)
      return
    }
    setPanelOpen(true)
    setError('This team member is no longer active.')
  }

  return (
    <>
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] right-3 z-40 flex w-[min(340px,calc(100vw-1.5rem))] flex-col gap-2 sm:right-5"
      >
        {toasts.map((toast) => (
          <button
            key={toast.id}
            type="button"
            onClick={() => openToast(toast)}
            className="pointer-events-auto flex w-full min-w-0 items-center gap-3 rounded-xl border border-[#DDE5DE] bg-white p-3 text-left shadow-[0_12px_36px_rgba(13,37,25,0.2)] transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] motion-reduce:transform-none motion-reduce:transition-none"
          >
            <TeamChatAvatar
              name={toast.senderName}
              personId={toast.senderId}
              photoUrl={avatarUrls[toast.senderId]}
              size={44}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-[#183628]">{toast.senderName}</span>
              <span className="mt-0.5 block truncate text-xs text-slate-600">{toast.preview}</span>
            </span>
          </button>
        ))}
      </div>

      <section
        ref={panelRef}
        aria-label="Team chat"
        aria-hidden={!panelOpen}
        inert={!panelOpen}
        data-open={panelOpen}
        className="admin-team-chat-panel"
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-[#2F6B52] bg-gradient-to-r from-[#153D2B] via-[#1F4D3A] to-[#2F6B52] px-3 py-3 text-white sm:px-4">
          {selectedMember && (
            <button
              type="button"
              onClick={closeConversation}
              aria-label="Back to team members"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A96E]"
            >
              <ArrowLeft aria-hidden="true" size={18} />
            </button>
          )}
          {selectedMember && (
            <TeamChatAvatar
              name={displayName(selectedMember)}
              personId={selectedMember.id}
              photoUrl={avatarUrls[selectedMember.id]}
              size={44}
              online={onlineMemberIds.has(selectedMember.id)}
            />
          )}
          <span className="min-w-0 flex-1">
            {selectedMember ? (
              <>
                <span className="block truncate text-sm font-semibold text-white">
                  {displayName(selectedMember)}
                </span>
                <span className="mt-1 flex min-w-0 items-center gap-1.5">
                  <span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold tracking-wide ${
                    selectedMember.admin_role === 'owner'
                      ? 'bg-[#0E3424] text-[#F2D992]'
                      : 'bg-[#DFF1E6] text-[#1F4D3A]'
                  }`}>
                    {roleLabel(selectedMember.admin_role)}
                  </span>
                  {onlineMemberIds.has(selectedMember.id) && (
                    <span className="flex items-center gap-1 text-[10px] font-medium text-[#DDF2E3]">
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#74D89A]" />
                      Online
                    </span>
                  )}
                </span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1.5 truncate text-sm font-semibold text-white">
                  Team chat
                  <TeamChatButterfly size={16} className="shrink-0" />
                </span>
                <span className="hidden truncate text-[11px] text-[#D8E8DC] sm:block">
                  Select a teammate to start chatting
                </span>
              </>
            )}
          </span>
          <button
            type="button"
            onClick={toggleMuted}
            aria-label={muted ? 'Unmute chat notifications' : 'Mute chat notifications'}
            title={muted ? 'Sound off' : 'Sound on'}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white/85 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A96E]"
          >
            {muted ? <VolumeX aria-hidden="true" size={17} /> : <Volume2 aria-hidden="true" size={17} />}
          </button>
          <button
            type="button"
            onClick={() => void enableDesktopNotifications()}
            aria-label={
              desktopPermission === 'granted'
                ? 'Desktop notifications enabled'
                : desktopPermission === 'denied'
                  ? 'Desktop notifications blocked'
                  : 'Enable desktop notifications'
            }
            title={
              desktopPermission === 'granted' ? 'Desktop alerts on' : 'Desktop alerts off'
            }
            disabled={desktopPermission === 'unsupported' || desktopPermission === 'granted' || desktopPermission === 'denied'}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white/85 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A96E] disabled:cursor-default disabled:opacity-70"
          >
            {desktopPermission === 'granted'
              ? <BellRing aria-hidden="true" size={17} />
              : desktopPermission === 'denied' || desktopPermission === 'unsupported'
                ? <BellOff aria-hidden="true" size={17} />
                : <Bell aria-hidden="true" size={17} />}
          </button>
          <button
            type="button"
            onClick={closePanel}
            aria-label="Close team chat"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white/85 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A96E]"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        {error && (
          <p role="alert" className="mx-3 mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-4 text-rose-800">
            {error}
          </p>
        )}

        {selectedMember ? (
          <>
            <div className="relative min-h-0 flex-1">
              <div
                ref={messageListRef}
                role="log"
                aria-label={`Messages with ${displayName(selectedMember)}`}
                aria-live="polite"
                onScroll={(event) => {
                  const list = event.currentTarget
                  const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 48
                  isAtBottomRef.current = atBottom
                  if (atBottom) {
                    if (newMessagesCount > 0) setNewMessagesCount(0)
                    if (needsReadRef.current) {
                      needsReadRef.current = false
                      void markIncomingRead(selectedMember.id)
                    }
                  }
                }}
                className="h-full min-h-0 overflow-y-auto bg-[linear-gradient(180deg,#EFF6F0_0%,#FAFBF8_100%)] px-3 py-4"
              >
                {loadingMessages ? (
                  <p className="text-center text-sm text-slate-500">Loading conversation…</p>
                ) : messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                    <span className="grid h-14 w-14 place-items-center rounded-full bg-[#E3F0E7] text-[#2F6B52]">
                      <MessageCircle aria-hidden="true" size={26} />
                    </span>
                    <p className="mt-3 text-sm font-semibold text-[#183628]">
                      Say hello to {displayName(selectedMember)}
                    </p>
                    <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">
                      Your private conversation starts with your first message.
                    </p>
                  </div>
                ) : (
                  messages.map((message, index) => {
                    const mine = message.sender_id === userId
                    const previous = messages[index - 1]
                    const next = messages[index + 1]
                    const sameDayAsPrevious = previous
                      ? chatDateKey(previous.created_at) === chatDateKey(message.created_at)
                      : false
                    const sameDayAsNext = next
                      ? chatDateKey(next.created_at) === chatDateKey(message.created_at)
                      : false
                    const continuesPrevious = Boolean(
                      previous && previous.sender_id === message.sender_id && sameDayAsPrevious
                    )
                    const continuesNext = Boolean(
                      next && next.sender_id === message.sender_id && sameDayAsNext
                    )
                    const startsNewDay = !previous || !sameDayAsPrevious
                    const joinedCorner = mine
                      ? `${continuesPrevious ? 'rounded-tr-md' : ''} ${continuesNext ? 'rounded-br-md' : ''}`
                      : `${continuesPrevious ? 'rounded-tl-md' : ''} ${continuesNext ? 'rounded-bl-md' : ''}`

                    return (
                      <Fragment key={message.id}>
                        {startsNewDay && (
                          <div className="my-4 flex items-center gap-2">
                            <span className="h-px flex-1 bg-[#DDE8DE]" />
                            <span className="rounded-full border border-[#E0EAE1] bg-white px-3 py-1 text-[10px] font-medium text-[#5D7162] shadow-sm">
                              {formatDaySeparator(message.created_at)}
                            </span>
                            <span className="h-px flex-1 bg-[#DDE8DE]" />
                          </div>
                        )}
                        <div className={`flex min-w-0 items-start ${mine ? 'justify-end' : 'justify-start'} ${continuesPrevious ? 'mt-1' : 'mt-3'}`}>
                          {!mine && (
                            continuesPrevious ? (
                              <span aria-hidden="true" className="w-7 shrink-0" />
                            ) : (
                              <TeamChatAvatar
                                name={displayName(selectedMember)}
                                personId={selectedMember.id}
                                photoUrl={avatarUrls[selectedMember.id]}
                                size={28}
                                online={onlineMemberIds.has(selectedMember.id)}
                              />
                            )
                          )}
                          <div className="flex min-w-0 max-w-[88%] flex-col">
                            <article className={`min-w-0 rounded-2xl px-3 py-2 shadow-sm ${joinedCorner} ${
                              mine
                                ? 'bg-gradient-to-br from-[#276247] to-[#153D2B] text-white'
                                : 'border border-[#D7E5DA] bg-white text-[#24352C]'
                            }`}>
                              <p className="whitespace-pre-wrap break-words text-sm leading-5">{message.body}</p>
                            </article>
                            {!continuesNext && (
                              <span className={`mt-1 flex items-center gap-1 text-[10px] ${mine ? 'justify-end text-slate-500' : 'text-slate-500'}`}>
                                <time dateTime={message.created_at}>{formatTime(message.created_at)}</time>
                                {mine && message.read_at && (
                                  <CheckCheck aria-label="Read" role="img" size={13} className="text-[#2F8A55]" />
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      </Fragment>
                    )
                  })
                )}
              </div>
              {newMessagesCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const list = messageListRef.current
                    if (list) {
                      isAtBottomRef.current = true
                      list.scrollTo({
                        top: list.scrollHeight,
                        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
                      })
                    }
                    setNewMessagesCount(0)
                    if (needsReadRef.current) {
                      needsReadRef.current = false
                      void markIncomingRead(selectedMember.id)
                    }
                  }}
                  className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[#CFE2D3] bg-white px-3 py-2 text-xs font-semibold text-[#1F4D3A] shadow-lg transition hover:bg-[#F0F7F1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
                >
                  <ArrowDown aria-hidden="true" size={14} />
                  {newMessagesCount} new {newMessagesCount === 1 ? 'message' : 'messages'}
                </button>
              )}
            </div>
            <form
              onSubmit={sendMessage}
              style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
              className={`flex min-w-0 shrink-0 items-end gap-2 border-t border-[#D7E5DA] bg-[#F5F9F5] p-3 ${
                panelOpen ? 'pr-[84px] sm:pr-3' : ''
              }`}
            >
              <label htmlFor="admin-team-chat-message" className="sr-only">Write a message</label>
              <textarea
                ref={inputRef}
                id="admin-team-chat-message"
                rows={1}
                value={draft}
                maxLength={1000}
                onChange={(event) => {
                  setDraft(event.target.value)
                  const textarea = event.currentTarget
                  textarea.style.height = 'auto'
                  const maxHeight = 104
                  textarea.style.height = `${Math.min(textarea.scrollHeight, maxHeight)}px`
                  textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden'
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    event.currentTarget.form?.requestSubmit()
                  }
                }}
                placeholder="Write a message…"
                autoComplete="off"
                className="min-h-11 max-h-[104px] min-w-0 flex-1 resize-none overflow-y-hidden rounded-lg border border-[#DDE5DE] bg-white px-3 py-2.5 text-sm leading-5 text-[#183628] outline-none placeholder:text-slate-400 focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
              />
              <button
                type="submit"
                disabled={!draft.trim() || sending}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#1F4D3A] px-3 text-sm font-semibold text-white transition hover:bg-[#173B2C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send aria-hidden="true" size={15} />
                <span>{sending ? 'Sending' : 'Send'}</span>
              </button>
            </form>
          </>
        ) : (
          <>
            <div className="shrink-0 p-3">
              <label htmlFor="admin-team-chat-search" className="sr-only">Search team members</label>
              <span className="relative block">
                <Search aria-hidden="true" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="admin-team-chat-search"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search team"
                  className="h-10 w-full rounded-lg border border-[#DDE5DE] bg-[#F8FAF8] pl-9 pr-3 text-sm text-[#183628] outline-none placeholder:text-slate-400 focus:border-[#2F6B52] focus:bg-white focus:ring-2 focus:ring-[#2F6B52]/15"
                />
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-20 sm:pb-2">
              {loadingMembers ? (
                <p className="p-3 text-sm text-slate-500">Loading team…</p>
              ) : filteredMembers.length === 0 ? (
                <p className="p-3 text-sm leading-5 text-slate-500">
                  {members.length === 0
                    ? 'No other active owners or staff are available yet.'
                    : 'No team members match your search.'}
                </p>
              ) : (
                <ul className="space-y-1">
                  {filteredMembers.map((member) => {
                    const unread = unreadCounts[member.id] ?? 0
                    const name = displayName(member)
                    const preview = lastMessages[member.id]
                    return (
                      <li key={member.id}>
                        <button
                          type="button"
                          onClick={() => void openConversation(member)}
                          className="flex min-h-[68px] w-full min-w-0 items-center gap-3 rounded-xl border border-transparent px-3 py-2 text-left transition hover:border-[#DCE9DF] hover:bg-gradient-to-r hover:from-[#F0F7F1] hover:to-[#FFFCF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2F6B52]"
                        >
                          <TeamChatAvatar
                            name={name}
                            personId={member.id}
                            photoUrl={avatarUrls[member.id]}
                            size={44}
                            online={onlineMemberIds.has(member.id)}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex min-w-0 items-center justify-between gap-2">
                              <span className={`truncate text-sm text-[#183628] ${unread > 0 ? 'font-bold' : 'font-medium'}`}>{name}</span>
                              {preview && <time className="shrink-0 text-[10px] text-slate-400">{formatTime(preview.created_at)}</time>}
                            </span>
                            <span className="mt-1 flex min-w-0 items-center gap-1.5">
                              <span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold tracking-wide ${
                                member.admin_role === 'owner'
                                  ? 'bg-[#1F4D3A] text-white'
                                  : 'bg-[#DFF1E6] text-[#1F4D3A]'
                              }`}>
                                {roleLabel(member.admin_role)}
                              </span>
                              {preview && (
                                <span className={`min-w-0 flex-1 truncate text-xs ${
                                  unread > 0 ? 'font-semibold text-[#1F4D3A]' : 'text-slate-500'
                                }`}>
                                  {preview.sender_id === userId ? 'You: ' : ''}{preview.body}
                                </span>
                              )}
                            </span>
                          </span>
                          {unread > 0 && (
                            <span
                              aria-label={`${unread} unread messages`}
                              className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[#C8A96E] px-1.5 text-[10px] font-bold tabular-nums text-[#24352C] ring-2 ring-white"
                            >
                              {unread > 9 ? '9+' : unread}
                            </span>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </section>

      <button
        ref={launcherRef}
        type="button"
        onClick={togglePanel}
        aria-label={panelOpen ? 'Close team chat' : 'Open team chat'}
        aria-expanded={panelOpen}
        className={`group ${pulseLauncher && !panelOpen ? 'admin-team-chat-pulse' : ''} fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-5 z-40 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#1A4731] text-white shadow-[0_8px_24px_rgba(13,37,25,0.3)] transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A96E] focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none sm:h-14 sm:w-14`}
      >
        <span className="relative grid h-8 w-8 place-items-center" aria-hidden="true">
          <MessageCircle
            size={30}
            fill="currentColor"
            strokeWidth={1.75}
            className={`absolute transition-all duration-200 motion-reduce:transition-none ${
              panelOpen ? 'rotate-[-45deg] scale-75 opacity-0' : 'rotate-0 scale-100 opacity-100'
            }`}
          />
          {!panelOpen && (
            <span className="pointer-events-none absolute flex -translate-y-0.5 items-center gap-[2px]" aria-hidden="true">
              <span className="h-1 w-1 rounded-full bg-[#1A4731]" />
              <span className="h-1 w-1 rounded-full bg-[#1A4731]" />
              <span className="h-1 w-1 rounded-full bg-[#1A4731]" />
            </span>
          )}
          <X
            size={24}
            strokeWidth={2.25}
            className={`absolute transition-all duration-200 motion-reduce:transition-none ${
              panelOpen ? 'rotate-0 scale-100 opacity-100' : 'rotate-45 scale-75 opacity-0'
            }`}
          />
          {!panelOpen && (
            <span className="absolute -left-3 -top-3 grid h-5 w-5 place-items-center rounded-full border-2 border-[#F4F7F5] bg-[#1A4731]">
              <TeamChatButterfly size={14} />
            </span>
          )}
        </span>
        {unreadTotal > 0 && (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#C9A24A] px-1 text-[10px] font-bold tabular-nums text-[#1E3328] ring-2 ring-[#F4F7F5]">
            {unreadTotal > 9 ? '9+' : unreadTotal}
          </span>
        )}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-full right-0 mb-2 hidden whitespace-nowrap rounded-md bg-[#153D2B] px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 md:block"
        >
          {panelOpen ? 'Close team chat' : 'Open team chat'}
        </span>
      </button>
    </>
  )
}
