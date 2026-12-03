"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Eye,
  Flag,
  Flame,
  ImagePlus,
  MapPin,
  MessageCircleHeart,
  Mic,
  Reply,
  Send,
  Smile,
  Square,
  Trash2,
  UserX,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ReportBlockModal } from "@/components/ReportBlockModal";
import { useAuth } from "@/context/AuthContext";
import { compressImageForUpload } from "@/lib/client/image-compress";
import { QUICK_EMOJIS } from "@/lib/constants";
import { getFirebaseDb } from "@/lib/firebase/client";
import { CURATED_MEMES } from "@/lib/memes-catalog";
import { photoProxyUrl } from "@/lib/server/sanitize";
import type {
  CampusPlace,
  ConversationChannel,
  ConversationRecord,
  DiscoverableProfile,
  MatchRecord,
  MessageRecord,
  MessageReplyPreview,
  MessageRequestRecord,
} from "@/lib/types";

function formatTime(val: unknown): string {
  if (!val) return "";
  try {
    const date =
      typeof (val as { toDate?: () => Date }).toDate === "function"
        ? (val as { toDate: () => Date }).toDate()
        : new Date(String(val));
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function formatDateBadge(val: unknown): string {
  if (!val) return "";
  try {
    const date =
      typeof (val as { toDate?: () => Date }).toDate === "function"
        ? (val as { toDate: () => Date }).toDate()
        : new Date(String(val));
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString([], {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

function MessagesContent() {
  const searchParams = useSearchParams();
  const initialChat = searchParams.get("chat");
  const { apiFetch, session, firebaseUser } = useAuth();

  const [activeTab, setActiveTab] = useState<ConversationChannel | "requests">(
    "primary"
  );
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [requests, setRequests] = useState<MessageRequestRecord[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(
    initialChat
  );
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(true);

  const activeConvId = selectedConvId ?? initialChat;

  const [draftText, setDraftText] = useState("");
  const [sending, setSending] = useState(false);
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<MessageReplyPreview | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [memeOpen, setMemeOpen] = useState(false);
  const [spotPickerOpen, setSpotPickerOpen] = useState(false);
  const [campusPlaces, setCampusPlaces] = useState<CampusPlace[]>([]);
  const [reportTarget, setReportTarget] = useState<{
    uid: string;
    name: string;
  } | null>(null);

  // Voice note recording
  const [recordingVoice, setRecordingVoice] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const optimisticSeqRef = useRef(0);

  const loadMatchesAndRequests = useCallback(async () => {
    const [mRes, rRes] = await Promise.all([
      apiFetch("/api/matches").then((r) => r.json()),
      apiFetch("/api/message-requests").then((r) => r.json()),
    ]);
    if (mRes?.matches) setMatches(mRes.matches);
    if (rRes?.requests) setRequests(rRes.requests);
  }, [apiFetch]);

  useEffect(() => {
    if (!session?.onboardingComplete) return;
    let cancelled = false;
    Promise.all([
      apiFetch("/api/matches").then((r) => r.json()),
      apiFetch("/api/message-requests").then((r) => r.json()),
    ])
      .then(([mRes, rRes]) => {
        if (cancelled) return;
        if (mRes?.matches) setMatches(mRes.matches);
        if (rRes?.requests) setRequests(rRes.requests);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [session?.onboardingComplete, apiFetch]);

  const toTimeMs = (val: unknown): number => {
    if (!val) return 0;
    if (typeof val === "object" && val !== null && "toMillis" in val) {
      const fn = (val as { toMillis?: () => number }).toMillis;
      if (typeof fn === "function") return fn.call(val);
    }
    if (typeof val === "string" || typeof val === "number") {
      const ms = new Date(val).getTime();
      return Number.isNaN(ms) ? 0 : ms;
    }
    return 0;
  };

  const markActiveRead = useCallback(
    (convId: string) => {
      const myUid = firebaseUser?.uid;
      if (!myUid) return;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? { ...c, unreadCounts: { ...(c.unreadCounts || {}), [myUid]: 0 } }
            : c
        )
      );
      void apiFetch("/api/messages", {
        method: "PATCH",
        body: JSON.stringify({ conversationId: convId, markRead: true }),
      }).catch(() => {});
    },
    [apiFetch, firebaseUser]
  );

  const refreshActiveMessages = useCallback(
    async (convId: string) => {
      try {
        const res = await apiFetch(
          `/api/messages?conversationId=${encodeURIComponent(convId)}`
        );
        const d = await res.json();
        if (Array.isArray(d.messages)) {
          setMessages(d.messages);
          const myUid = firebaseUser?.uid;
          if (
            myUid &&
            d.messages.some(
              (m: MessageRecord) =>
                m.senderId !== myUid && !(m.readBy || []).includes(myUid)
            )
          ) {
            markActiveRead(convId);
          }
        }
      } catch {
        // Ignore transient sync error
      }
    },
    [apiFetch, firebaseUser, markActiveRead]
  );

  useEffect(() => {
    if (!firebaseUser || !session?.onboardingComplete) return;
    let cancelled = false;
    const db = getFirebaseDb();
    const q = query(
      collection(db, "conversations"),
      where("participants", "array-contains", firebaseUser.uid)
    );

    const loadConvsFallback = () => {
      apiFetch("/api/messages")
        .then((r) => r.json())
        .then((d) => {
          if (!cancelled && Array.isArray(d.conversations)) {
            setConversations(d.conversations);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoadingConvs(false);
        });
    };

    loadConvsFallback();

    const syncInterval = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadConvsFallback();
      }
    }, 5000);

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .filter((doc) => doc.data()?.active === true)
          .sort(
            (a, b) => toTimeMs(b.data()?.updatedAt) - toTimeMs(a.data()?.updatedAt)
          )
          .map((doc) => {
            const d = doc.data();
            return {
              id: doc.id,
              matchId: String(d.matchId || doc.id),
              participants: d.participants as [string, string],
              campusId: String(d.campusId || ""),
              channel: (d.channel as ConversationChannel) || "primary",
              active: Boolean(d.active),
              aliases: d.aliases || {},
              identityRevealedBy: d.identityRevealedBy || [],
              lastMessageText: d.lastMessageText || "",
              lastMessageSenderId: d.lastMessageSenderId || "",
              lastMessageAt: d.lastMessageAt,
              unreadCounts: d.unreadCounts || {},
              typing: d.typing || {},
              lastReadAt: d.lastReadAt || {},
              updatedAt: d.updatedAt,
            } as ConversationRecord;
          });
        setConversations(list);
        setLoadingConvs(false);
      },
      () => {
        loadConvsFallback();
      }
    );

    return () => {
      cancelled = true;
      clearInterval(syncInterval);
      unsub();
    };
  }, [firebaseUser, session?.onboardingComplete, apiFetch]);

  useEffect(() => {
    if (!firebaseUser || !activeConvId) return;
    let cancelled = false;
    const db = getFirebaseDb();
    const q = query(
      collection(db, "messages"),
      where("participants", "array-contains", firebaseUser.uid)
    );

    const mergeWithOptimistic = (serverList: MessageRecord[]) => {
      setMessages((prev) => {
        const pendingOptimistic = prev.filter((m) =>
          m.id.startsWith("optimistic-")
        );
        if (pendingOptimistic.length === 0) return serverList;
        return [...serverList, ...pendingOptimistic];
      });
    };

    const syncActiveNow = () => {
      apiFetch(`/api/messages?conversationId=${encodeURIComponent(activeConvId)}`)
        .then((r) => r.json())
        .then((d) => {
          if (!cancelled && Array.isArray(d.messages)) {
            mergeWithOptimistic(d.messages);
            markActiveRead(activeConvId);
          }
        })
        .catch(() => {});
    };

    syncActiveNow();

    const activePoll = setInterval(() => {
      if (document.visibilityState === "visible") {
        syncActiveNow();
      }
    }, 1200);

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .filter((doc) => doc.data()?.conversationId === activeConvId)
          .sort(
            (a, b) => toTimeMs(a.data()?.createdAt) - toTimeMs(b.data()?.createdAt)
          )
          .map((doc) => {
            const d = doc.data();
            return {
              id: doc.id,
              conversationId: d.conversationId,
              participants: d.participants,
              senderId: d.senderId,
              type: d.type || "text",
              text: d.text || "",
              mediaPath: d.mediaPath,
              memeId: d.memeId,
              placePayload: d.placePayload,
              replyTo: d.replyTo,
              reactions: d.reactions || {},
              deleted: Boolean(d.deleted),
              readBy: d.readBy || [],
              createdAt: d.createdAt,
            } as MessageRecord;
          });
        mergeWithOptimistic(list);
        markActiveRead(activeConvId);
      },
      () => {
        syncActiveNow();
      }
    );

    return () => {
      cancelled = true;
      clearInterval(activePoll);
      unsub();
    };
  }, [firebaseUser, activeConvId, apiFetch, markActiveRead]);

  const visibleMessages = activeConvId ? messages : [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
  }, [visibleMessages.length]);

  const partnerMap = useMemo(() => {
    const map = new Map<string, DiscoverableProfile>();
    matches.forEach((m) => {
      if (m.otherProfile) map.set(m.otherProfile.uid, m.otherProfile);
    });
    return map;
  }, [matches]);

  const filteredConversations = useMemo(
    () =>
      conversations.filter(
        (c) => (c.channel || "primary") === (activeTab === "general" ? "general" : "primary")
      ),
    [conversations, activeTab]
  );

  const activeConversation =
    conversations.find((c) => c.id === activeConvId) || null;
  const activePartnerUid =
    activeConversation?.participants.find((u) => u !== firebaseUser?.uid) || "";
  const activePartner = partnerMap.get(activePartnerUid) || null;
  const isGeneralAlias = activeConversation?.channel === "general";
  const partnerAlias =
    (activePartnerUid && activeConversation?.aliases?.[activePartnerUid]) ||
    "Campus Mystery";
  const partnerDisplayName = isGeneralAlias
    ? partnerAlias
    : activePartner
    ? `${activePartner.firstName}, ${activePartner.age}`
    : "Campus Match";
  const partnerIsTyping = Boolean(
    activePartnerUid && activeConversation?.typing?.[activePartnerUid]
  );

  const sendTypingStatus = useCallback(
    (typing: boolean) => {
      if (!activeConvId || isTypingRef.current === typing) return;
      isTypingRef.current = typing;
      void apiFetch("/api/messages", {
        method: "PATCH",
        body: JSON.stringify({ conversationId: activeConvId, typing }),
      }).catch(() => {});
    },
    [activeConvId, apiFetch]
  );

  const handleDraftChange = (val: string) => {
    setDraftText(val);
    if (val.trim()) {
      sendTypingStatus(true);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => sendTypingStatus(false), 2200);
    } else {
      sendTypingStatus(false);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId || !draftText.trim() || !firebaseUser) return;
    sendTypingStatus(false);
    const content = draftText.trim();
    const replyPayload = replyTo;
    optimisticSeqRef.current += 1;
    const optimisticId = `optimistic-${optimisticSeqRef.current}`;
    const nowIso = new Date().toISOString();

    setDraftText("");
    setReplyTo(null);
    setEmojiOpen(false);

    // Optimistic immediate UI update so chat drops instantly with zero input lock
    setMessages((prev) => [
      ...prev,
      {
        id: optimisticId,
        conversationId: activeConvId,
        participants: activeConversation?.participants || [firebaseUser.uid, activePartnerUid],
        senderId: firebaseUser.uid,
        type: "text",
        text: content,
        ...(replyPayload ? { replyTo: replyPayload } : {}),
        reactions: {},
        deleted: false,
        readBy: [firebaseUser.uid],
        createdAt: nowIso,
      },
    ]);
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConvId
          ? {
              ...c,
              lastMessageText: content,
              lastMessageSenderId: firebaseUser.uid,
              lastMessageAt: nowIso,
              updatedAt: nowIso,
            }
          : c
      )
    );

    try {
      const res = await apiFetch("/api/messages", {
        method: "POST",
        body: JSON.stringify({
          conversationId: activeConvId,
          type: "text",
          text: content,
          ...(replyPayload ? { replyTo: replyPayload } : {}),
        }),
      });
      const data = await res.json();
      if (res.ok && data?.message) {
        setMessages((prev) => {
          const alreadySynced = prev.some((m) => m.id === data.message.id);
          if (alreadySynced) {
            return prev.filter((m) => m.id !== optimisticId);
          }
          return prev.map((m) => (m.id === optimisticId ? data.message : m));
        });
      } else if (!res.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
    }
  };

  const handleSendImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeConvId) return;
    setSending(true);
    try {
      const prepared = await compressImageForUpload(file);
      const formData = new FormData();
      formData.append("file", prepared);
      formData.append("kind", "chat_image");
      formData.append("conversationId", activeConvId);
      const up = await apiFetch("/api/media", { method: "POST", body: formData });
      const upData = await up.json();
      if (up.ok && upData.storagePath) {
        const res = await apiFetch("/api/messages", {
          method: "POST",
          body: JSON.stringify({
            conversationId: activeConvId,
            type: "image",
            mediaPath: upData.storagePath,
          }),
        });
        if (res.ok) await refreshActiveMessages(activeConvId);
      }
    } finally {
      setSending(false);
    }
  };

  const toggleVoiceNote = async () => {
    if (!activeConvId) return;
    if (recordingVoice && recorderRef.current) {
      recorderRef.current.stop();
      setRecordingVoice(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const file = new File([blob], "voice-msg.webm", { type: "audio/webm" });
        const formData = new FormData();
        formData.append("file", file);
        formData.append("kind", "voice");
        formData.append("conversationId", activeConvId);
        const up = await apiFetch("/api/media", {
          method: "POST",
          body: formData,
        });
        const upData = await up.json();
        if (up.ok && upData.storagePath) {
          await apiFetch("/api/messages", {
            method: "POST",
            body: JSON.stringify({
              conversationId: activeConvId,
              type: "voice",
              mediaPath: upData.storagePath,
            }),
          });
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecordingVoice(true);
    } catch {
      // Microphone blocked
    }
  };

  const handleSendMeme = async (memeId: string) => {
    if (!activeConvId) return;
    setMemeOpen(false);
    const res = await apiFetch("/api/messages", {
      method: "POST",
      body: JSON.stringify({
        conversationId: activeConvId,
        type: "meme",
        memeId,
      }),
    });
    if (res.ok) await refreshActiveMessages(activeConvId);
  };

  const openSpotPicker = async () => {
    setSpotPickerOpen((v) => !v);
    setMemeOpen(false);
    setEmojiOpen(false);
    if (campusPlaces.length === 0) {
      const res = await apiFetch("/api/campus-places");
      const data = await res.json();
      if (res.ok) setCampusPlaces(data.places || []);
    }
  };

  const handleSendPlace = async (place: CampusPlace) => {
    if (!activeConvId || sending) return;
    setSending(true);
    setSpotPickerOpen(false);
    try {
      const res = await apiFetch("/api/messages", {
        method: "POST",
        body: JSON.stringify({
          conversationId: activeConvId,
          type: "campus_place",
          placePayload: {
            placeId: place.id,
            name: place.name,
            category: place.category,
            description: place.description,
            landmark: place.landmark,
            lat: place.lat,
            lng: place.lng,
          },
        }),
      });
      if (res.ok) await refreshActiveMessages(activeConvId);
    } finally {
      setSending(false);
    }
  };

  const handleMessageReaction = async (messageId: string, emoji: string) => {
    if (!activeConvId) return;
    await apiFetch("/api/messages", {
      method: "PATCH",
      body: JSON.stringify({
        conversationId: activeConvId,
        messageId,
        reactionEmoji: emoji,
      }),
    });
    await refreshActiveMessages(activeConvId);
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!activeConvId) return;
    await apiFetch("/api/messages", {
      method: "PATCH",
      body: JSON.stringify({
        conversationId: activeConvId,
        messageId,
        deleteMessage: true,
      }),
    });
    await refreshActiveMessages(activeConvId);
  };

  const handleRevealIdentity = async () => {
    if (!activeConvId) return;
    await apiFetch("/api/messages", {
      method: "PATCH",
      body: JSON.stringify({
        conversationId: activeConvId,
        revealIdentity: true,
      }),
    });
  };

  const handleUnmatch = async () => {
    if (!activeConvId) return;
    await apiFetch(`/api/matches/${encodeURIComponent(activeConvId)}`, {
      method: "DELETE",
    });
    setSelectedConvId(null);
    await loadMatchesAndRequests();
  };

  const handleRequestAction = async (
    requestId: string,
    action: "accept" | "decline" | "ignore"
  ) => {
    const res = await apiFetch("/api/message-requests", {
      method: "PUT",
      body: JSON.stringify({ requestId, action }),
    });
    const data = await res.json();
    if (res.ok) {
      setRequests((prev) => prev.filter((r) => r.id !== requestId));
      if (action === "accept" && data.conversationId) {
        setActiveTab(data.channel === "general" ? "general" : "primary");
        setSelectedConvId(data.conversationId);
        await loadMatchesAndRequests();
      }
    }
  };

  return (
    <AppShell>
      <div className="card-surface grid h-[calc(100dvh-10.5rem)] min-h-[380px] overflow-hidden rounded-2xl sm:rounded-[2rem] md:min-h-[540px] md:grid-cols-[300px_1fr] lg:h-[calc(100dvh-4.5rem)]">
        {/* Left Pane: Instagram-style Primary / General / Requests Tabs */}
        <aside
          className={`min-h-0 flex-col border-b border-[var(--border-subtle)] md:border-b-0 md:border-r ${
            activeConvId && activeTab !== "requests" ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="border-b border-[var(--border-subtle)] px-4 pt-4 pb-3">
            <h1 className="font-display text-2xl font-semibold">Messages</h1>
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-1">
              {(
                [
                  { id: "primary", label: "Primary" },
                  { id: "general", label: "General" },
                  { id: "requests", label: `Requests (${requests.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`rounded-xl py-1.5 text-[11px] font-semibold transition ${
                    activeTab === t.id
                      ? "bg-[var(--accent-burgundy)] text-white shadow-sm"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
            {activeTab === "requests" ? (
              requests.length === 0 ? (
                <p className="p-6 text-center text-xs text-[var(--text-muted)]">
                  No pending message requests. One-message requests from
                  eligible students appear here.
                </p>
              ) : (
                requests.map((req) => (
                  <div
                    key={req.id}
                    className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">
                        {req.viaIncognito
                          ? req.fromAlias || "Campus Mystery"
                          : `${req.senderProfile?.firstName || "Student"}, ${
                              req.senderProfile?.age || ""
                            }`}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setReportTarget({
                            uid: req.fromUid,
                            name: req.senderProfile?.firstName || "Sender",
                          })
                        }
                        className="text-[var(--text-muted)] hover:text-red-500"
                        title="Report or Block Sender"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      &ldquo;{req.text}&rdquo;
                    </p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRequestAction(req.id, "accept")}
                        className="romantic-gradient flex-1 rounded-xl py-1.5 text-[11px] font-semibold text-white"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestAction(req.id, "decline")}
                        className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)]"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestAction(req.id, "ignore")}
                        className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-muted)]"
                      >
                        Ignore
                      </button>
                    </div>
                  </div>
                ))
              )
            ) : loadingConvs ? (
              <p className="p-4 text-xs text-[var(--text-muted)]">
                Loading conversations...
              </p>
            ) : filteredConversations.length === 0 ? (
              <div className="p-6 text-center">
                <MessageCircleHeart className="mx-auto h-8 w-8 text-[var(--accent-burgundy)]" />
                <p className="mt-2 text-xs font-medium text-[var(--text-secondary)]">
                  {activeTab === "general"
                    ? "Accepted Incognito alias conversations appear here."
                    : "Match with someone in Discover or Matches to unlock Primary chat!"}
                </p>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const otherUid =
                  conv.participants.find((u) => u !== firebaseUser?.uid) || "";
                const partner = partnerMap.get(otherUid);
                const unread = Number(
                  conv.unreadCounts?.[firebaseUser?.uid || ""] || 0
                );
                const selected = conv.id === activeConvId;
                const label =
                  conv.channel === "general"
                    ? conv.aliases?.[otherUid] || "Campus Mystery"
                    : partner
                    ? `${partner.firstName}, ${partner.age}`
                    : "Campus Match";

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      setSelectedConvId(conv.id);
                      markActiveRead(conv.id);
                    }}
                    className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition ${
                      selected
                        ? "bg-[var(--bg-soft-pink)]/70"
                        : "hover:bg-[var(--bg-lavender)]/35"
                    }`}
                  >
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-[var(--bg-lavender)]">
                      {conv.channel !== "general" && partner?.photos?.[0] ? (
                        <img
                          src={photoProxyUrl(partner.photos[0].storagePath)}
                          alt={partner.firstName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center font-display text-lg font-semibold text-[var(--accent-burgundy)]">
                          ?
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold">{label}</p>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {formatTime(conv.lastMessageAt)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p className="flex min-w-0 items-center gap-1 truncate text-xs text-[var(--text-secondary)]">
                          {conv.lastMessageSenderId === firebaseUser?.uid && (
                            <CheckCheck className="h-3.5 w-3.5 shrink-0 text-[#53bdeb]" />
                          )}
                          <span className="truncate">
                            {conv.lastMessageText || "Start the conversation"}
                          </span>
                        </p>
                        {unread > 0 && (
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#25d366] px-1.5 text-[10px] font-bold text-white">
                            {unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Chat Pane */}
        <section
          className={`min-h-0 flex-col ${
            activeConvId && activeTab !== "requests"
              ? "flex"
              : "hidden md:flex"
          }`}
        >
          {activeConversation ? (
            <>
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5 sm:px-6">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedConvId(null)}
                    className="rounded-full p-1.5 text-[var(--text-secondary)] md:hidden"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <div className="h-10 w-10 overflow-hidden rounded-full bg-[var(--bg-soft-pink)]">
                    {!isGeneralAlias && activePartner?.photos?.[0] ? (
                      <img
                        src={photoProxyUrl(activePartner.photos[0].storagePath)}
                        alt={activePartner.firstName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-display text-lg font-semibold text-[var(--accent-burgundy)]">
                        ?
                      </div>
                    )}
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold">
                      {partnerDisplayName}
                    </h2>
                    <p
                      className={`text-[11px] ${
                        partnerIsTyping || activePartner?.isOnline
                          ? "font-medium text-emerald-600 dark:text-emerald-400"
                          : "text-[var(--text-muted)]"
                      }`}
                    >
                      {partnerIsTyping
                        ? "typing..."
                        : isGeneralAlias
                        ? "General · Incognito Alias Chat"
                        : activePartner?.isOnline
                        ? `Online · ${activePartner.course}`
                        : activePartner
                        ? `${activePartner.course} · ${activePartner.academicYear}`
                        : "Primary Chat"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {isGeneralAlias &&
                    !activeConversation.identityRevealedBy?.includes(
                      firebaseUser?.uid || ""
                    ) && (
                      <button
                        type="button"
                        onClick={handleRevealIdentity}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--accent-burgundy)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--accent-burgundy)]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Reveal Identity
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() =>
                      setReportTarget({
                        uid: activePartnerUid,
                        name: partnerDisplayName,
                      })
                    }
                    title="Report or Block"
                    className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--bg-soft-pink)]/40 hover:text-[var(--accent-burgundy)]"
                  >
                    <Flag className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleUnmatch}
                    title="Unmatch"
                    className="rounded-full p-2 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                  >
                    <UserX className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* WhatsApp-style Message Feed */}
              <div
                onClick={() => setSelectedMsgId(null)}
                className="flex-1 space-y-1.5 overflow-y-auto bg-[#efeae2] px-3 py-4 dark:bg-[#0b141a] sm:px-5"
              >
                {visibleMessages.map((msg, idx) => {
                  const isMine = msg.senderId === firebaseUser?.uid;
                  const readByPartner = Boolean(
                    activePartnerUid && msg.readBy?.includes(activePartnerUid)
                  );
                  const memeObj =
                    msg.type === "meme"
                      ? CURATED_MEMES.find((m) => m.id === msg.memeId)
                      : null;
                  const reactionValues = Object.values(msg.reactions || {});
                  const dateLabel = formatDateBadge(msg.createdAt);
                  const prevDateLabel =
                    idx > 0 ? formatDateBadge(visibleMessages[idx - 1].createdAt) : "";
                  const showDateDivider = dateLabel && dateLabel !== prevDateLabel;
                  const isMenuOpen = selectedMsgId === msg.id;

                  const timestampAndTick = (
                    <span className="inline-flex shrink-0 items-center gap-1 select-none text-[10px] leading-none text-[#667781] dark:text-[#8696a0]">
                      <span>{formatTime(msg.createdAt)}</span>
                      {isMine &&
                        (readByPartner ? (
                          <CheckCheck
                            aria-label="Read"
                            className="h-3.5 w-3.5 text-[#0284c7] dark:text-[#53bdeb]"
                          />
                        ) : (
                          <Check
                            aria-label="Sent"
                            className="h-3.5 w-3.5 text-[#667781] dark:text-[#8696a0]"
                          />
                        ))}
                    </span>
                  );

                  return (
                    <div key={msg.id}>
                      {showDateDivider && (
                        <div className="my-3 flex justify-center">
                          <span className="rounded-lg bg-white/90 px-3 py-1 text-[11px] font-medium text-[#54656f] shadow-xs dark:bg-[#182229] dark:text-[#8696a0]">
                            {dateLabel}
                          </span>
                        </div>
                      )}

                      <div
                        className={`group relative flex flex-col ${
                          isMine ? "items-end" : "items-start"
                        } ${reactionValues.length > 0 ? "mb-3" : ""}`}
                      >
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!msg.deleted) {
                              setSelectedMsgId((prev) =>
                                prev === msg.id ? null : msg.id
                              );
                            }
                          }}
                          className={`relative max-w-[85%] cursor-pointer sm:max-w-[72%] ${
                            msg.deleted
                              ? "rounded-2xl border border-dashed border-black/15 bg-white/75 px-3.5 py-2 text-xs italic text-[#667781] dark:border-white/15 dark:bg-[#202c33]/75 dark:text-[#8696a0]"
                              : msg.type === "campus_place" && msg.placePayload
                              ? `rounded-2xl p-3 shadow-xs ${
                                  isMine
                                    ? "rounded-tr-xs bg-[#d9fdd3] text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]"
                                    : "rounded-tl-xs bg-white text-[#111b21] dark:bg-[#202c33] dark:text-[#e9edef]"
                                }`
                              : msg.type === "image" && msg.mediaPath
                              ? `overflow-hidden rounded-2xl p-1.5 shadow-xs ${
                                  isMine
                                    ? "rounded-tr-xs bg-[#d9fdd3] dark:bg-[#005c4b]"
                                    : "rounded-tl-xs bg-white dark:bg-[#202c33]"
                                }`
                              : msg.type === "voice" && msg.mediaPath
                              ? `rounded-2xl px-3 py-2 shadow-xs ${
                                  isMine
                                    ? "rounded-tr-xs bg-[#d9fdd3] dark:bg-[#005c4b]"
                                    : "rounded-tl-xs bg-white dark:bg-[#202c33]"
                                }`
                              : msg.type === "meme" && memeObj
                              ? "overflow-hidden rounded-2xl shadow-xs"
                              : `rounded-2xl px-3.5 py-2 shadow-xs ${
                                  isMine
                                    ? "rounded-tr-xs bg-[#d9fdd3] text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]"
                                    : "rounded-tl-xs bg-white text-[#111b21] dark:bg-[#202c33] dark:text-[#e9edef]"
                                }`
                          }`}
                        >
                          {!msg.deleted && msg.replyTo && (
                            <div className="mb-1.5 rounded-lg border-l-4 border-[#06cf9c] bg-black/5 px-2.5 py-1 text-[11px] text-[#54656f] dark:bg-white/10 dark:text-[#d1d7db]">
                              <p className="truncate">{msg.replyTo.text}</p>
                            </div>
                          )}

                          {msg.deleted ? (
                            <div className="flex items-end gap-2">
                              <span>Message deleted</span>
                              {timestampAndTick}
                            </div>
                          ) : msg.type === "campus_place" && msg.placePayload ? (
                            <div className="min-w-[210px]">
                              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-burgundy)] dark:text-emerald-300">
                                <MapPin className="h-3.5 w-3.5" />
                                Campus Meetup Spot
                              </div>
                              <p className="mt-1 text-sm font-semibold">
                                {msg.placePayload.name}
                              </p>
                              <p className="mt-0.5 text-xs opacity-80">
                                {msg.placePayload.landmark ||
                                  msg.placePayload.description}
                              </p>
                              <div className="mt-2.5 flex items-end justify-between gap-2">
                                <Link
                                  href={`/map?place=${encodeURIComponent(
                                    msg.placePayload.placeId
                                  )}`}
                                  className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent-burgundy)] px-3 py-1.5 text-[11px] font-semibold text-white"
                                >
                                  View on Map
                                </Link>
                                {timestampAndTick}
                              </div>
                            </div>
                          ) : msg.type === "image" && msg.mediaPath ? (
                            <div>
                              <img
                                src={photoProxyUrl(msg.mediaPath)}
                                alt="Shared chat image"
                                className="max-h-64 rounded-xl object-cover"
                              />
                              <div className="mt-1 flex justify-end px-1">
                                {timestampAndTick}
                              </div>
                            </div>
                          ) : msg.type === "voice" && msg.mediaPath ? (
                            <div>
                              <audio
                                controls
                                src={photoProxyUrl(msg.mediaPath)}
                                className="max-w-full"
                              />
                              <div className="mt-1 flex justify-end">
                                {timestampAndTick}
                              </div>
                            </div>
                          ) : msg.type === "meme" && memeObj ? (
                            <div
                              className="max-w-xs p-3.5 text-white"
                              style={{
                                background: `linear-gradient(135deg, ${memeObj.accentFrom}, ${memeObj.accentTo})`,
                              }}
                            >
                              <span className="text-[10px] font-semibold uppercase opacity-80">
                                {memeObj.category}
                              </span>
                              <p className="mt-1 text-xs font-bold">
                                {memeObj.topText}
                              </p>
                              <p className="mt-1 text-xs">{memeObj.bottomText}</p>
                              <div className="mt-1.5 flex justify-end">
                                <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[10px] text-white/95">
                                  {formatTime(msg.createdAt)}
                                  {isMine &&
                                    (readByPartner ? (
                                      <CheckCheck className="h-3.5 w-3.5 text-[#53bdeb]" />
                                    ) : (
                                      <Check className="h-3.5 w-3.5 text-white/90" />
                                    ))}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-end gap-x-2.5 gap-y-0.5 text-sm leading-relaxed">
                              <span className="break-words whitespace-pre-wrap">
                                {msg.text}
                              </span>
                              <span className="ml-auto translate-y-0.5">
                                {timestampAndTick}
                              </span>
                            </div>
                          )}

                          {reactionValues.length > 0 && (
                            <span
                              className={`absolute -bottom-2.5 ${
                                isMine ? "right-2" : "left-2"
                              } rounded-full border border-[var(--border-subtle)] bg-white px-1.5 py-0.5 text-xs shadow-sm dark:bg-[#202c33]`}
                            >
                              {reactionValues.join("")}
                            </span>
                          )}
                        </div>

                        {/* Tap/Hover Quick Reaction & Reply Pill */}
                        {!msg.deleted && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`mt-1 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-xs shadow-md dark:bg-[#202c33] ${
                              isMenuOpen
                                ? "flex"
                                : "hidden sm:group-hover:flex"
                            }`}
                          >
                            {["❤️", "😂", "💀", "🔥"].map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => {
                                  setSelectedMsgId(null);
                                  void handleMessageReaction(msg.id, em);
                                }}
                                className="transition hover:scale-125"
                              >
                                {em}
                              </button>
                            ))}
                            <span className="mx-0.5 h-3 w-px bg-[var(--border-subtle)]" />
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMsgId(null);
                                setReplyTo({
                                  messageId: msg.id,
                                  senderId: msg.senderId,
                                  text: msg.text,
                                });
                              }}
                              title="Reply"
                              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            >
                              <Reply className="h-3.5 w-3.5" />
                            </button>
                            {isMine && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedMsgId(null);
                                  void handleDeleteMessage(msg.id);
                                }}
                                title="Delete message"
                                className="text-[var(--text-secondary)] hover:text-red-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Reply preview bar */}
              {replyTo && (
                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-lavender)]/40 px-4 py-2 text-xs">
                  <span className="truncate">
                    Replying to: &ldquo;{replyTo.text}&rdquo;
                  </span>
                  <button type="button" onClick={() => setReplyTo(null)}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Popovers: Emoji, Meme, Campus Spot */}
              {emojiOpen && (
                <div className="flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
                  {QUICK_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleDraftChange(`${draftText}${emoji}`)}
                      className="rounded-xl p-1.5 text-lg hover:bg-[var(--bg-lavender)]/40"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}

              {memeOpen && (
                <div className="max-h-52 overflow-y-auto border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-burgundy)]">
                    Send a Curated Campus Meme
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {CURATED_MEMES.slice(0, 8).map((meme) => (
                      <button
                        key={meme.id}
                        type="button"
                        onClick={() => handleSendMeme(meme.id)}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-2.5 text-left hover:border-[var(--accent-burgundy)]"
                      >
                        <p className="text-xs font-semibold">{meme.title}</p>
                        <p className="truncate text-[10px] text-[var(--text-muted)]">
                          {meme.topText}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {spotPickerOpen && (
                <div className="max-h-48 overflow-y-auto border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-burgundy)]">
                    Suggest a Public Campus Meeting Spot
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {campusPlaces.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => handleSendPlace(place)}
                        className="flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-2.5 text-left hover:border-[var(--accent-burgundy)]"
                      >
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-burgundy)]" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold">
                            {place.name}
                          </p>
                          <p className="truncate text-[10px] text-[var(--text-muted)]">
                            {place.landmark}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Composer */}
              <form
                onSubmit={handleSendText}
                className="flex items-center gap-1 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-2.5 sm:gap-1.5 sm:px-5 sm:py-3"
              >
                <button
                  type="button"
                  onClick={() => {
                    setEmojiOpen((v) => !v);
                    setMemeOpen(false);
                    setSpotPickerOpen(false);
                  }}
                  title="Emoji"
                  className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-lavender)]/40 sm:p-2"
                >
                  <Smile className="h-4.5 w-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMemeOpen((v) => !v);
                    setEmojiOpen(false);
                    setSpotPickerOpen(false);
                  }}
                  title="Send Meme"
                  className="rounded-full p-1.5 text-[var(--accent-burgundy)] hover:bg-[var(--bg-soft-pink)]/40 sm:p-2"
                >
                  <Flame className="h-4.5 w-4.5" />
                </button>
                <label
                  title="Share Photo"
                  className="cursor-pointer rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-lavender)]/40 sm:p-2"
                >
                  <ImagePlus className="h-4.5 w-4.5" />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleSendImage}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={toggleVoiceNote}
                  title="Voice Message"
                  className={`rounded-full p-1.5 sm:p-2 ${
                    recordingVoice
                      ? "bg-red-600 text-white"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-lavender)]/40"
                  }`}
                >
                  {recordingVoice ? (
                    <Square className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4.5 w-4.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={openSpotPicker}
                  title="Suggest public campus spot"
                  className="rounded-full p-1.5 text-[var(--accent-burgundy)] hover:bg-[var(--bg-soft-pink)]/50 sm:p-2"
                >
                  <MapPin className="h-4.5 w-4.5" />
                </button>

                <input
                  type="text"
                  value={draftText}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  placeholder={`Message ${partnerDisplayName}...`}
                  className="min-w-0 flex-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-2.5 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={!draftText.trim()}
                  className="romantic-gradient flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white shadow-sm transition hover:opacity-95 disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="rounded-2xl bg-[var(--bg-lavender)] p-4 text-[var(--accent-burgundy)]">
                <MessageCircleHeart className="h-7 w-7" />
              </div>
              <h2 className="font-display mt-4 text-3xl font-semibold">
                Instagram-Inspired Campus Inbox
              </h2>
              <p className="mt-1 max-w-xs text-xs text-[var(--text-secondary)]">
                Switch between Primary (mutual matches), General (Incognito
                alias chats), and Requests.
              </p>
            </div>
          )}
        </section>
      </div>

      {reportTarget && (
        <ReportBlockModal
          open={Boolean(reportTarget)}
          targetUid={reportTarget.uid}
          targetName={reportTarget.name}
          onClose={() => setReportTarget(null)}
          onActionComplete={() => {
            setSelectedConvId(null);
            void loadMatchesAndRequests();
          }}
        />
      )}
    </AppShell>
  );
}

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="card-surface flex h-[540px] items-center justify-center rounded-[2rem]">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-[var(--accent-rose)] border-t-[var(--accent-burgundy)]" />
          </div>
        </AppShell>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}
