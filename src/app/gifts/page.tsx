"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Gift,
  Heart,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import type { MatchRecord } from "@/lib/types";

type GiftCategory = "Bouquets" | "Soft & cuddly" | "Little gestures" | "Date treats";
interface GiftIdea {
  id: string;
  name: string;
  category: GiftCategory;
  price: number;
  emoji: string;
  colors: string;
  note: string;
  tag?: string;
}

const GIFT_IDEAS: GiftIdea[] = [
  { id: "sunset-blooms", name: "Golden hour blooms", category: "Bouquets", price: 449, emoji: "🌷", colors: "from-[#f9d8dd] via-[#fce9df] to-[#e7d6ef]", note: "A soft mix of seasonal flowers, wrapped in blush paper.", tag: "Campus fave" },
  { id: "little-roses", name: "A dozen little roses", category: "Bouquets", price: 699, emoji: "🌹", colors: "from-[#f3cbd1] via-[#f8e3df] to-[#f2d8eb]", note: "Classic, but make it a little bit yours." },
  { id: "soft-bear", name: "The soft-launch bear", category: "Soft & cuddly", price: 529, emoji: "🧸", colors: "from-[#f2dcc9] via-[#f9eddd] to-[#efe2d7]", note: "A pocket-sized cuddle for long lecture days.", tag: "Extra huggable" },
  { id: "cloud-plush", name: "Cloud nine plushie", category: "Soft & cuddly", price: 399, emoji: "☁️", colors: "from-[#dce9f3] via-[#f2eafb] to-[#f8e1ed]", note: "Very soft. Very easy to miss during study hall." },
  { id: "love-note", name: "Little love-note set", category: "Little gestures", price: 149, emoji: "💌", colors: "from-[#f8dadd] via-[#fff0e6] to-[#eadcf0]", note: "Tiny handwritten notes for the in-between moments." },
  { id: "pressed-bookmark", name: "Pressed-flower bookmark", category: "Little gestures", price: 189, emoji: "🌼", colors: "from-[#f5e7bd] via-[#f7eddf] to-[#dfead8]", note: "A little reminder to smile on library days." },
  { id: "coffee-date", name: "Two coffees, one date", category: "Date treats", price: 299, emoji: "☕", colors: "from-[#e9d4c7] via-[#f7e7df] to-[#f0d6df]", note: "A sweet campus café date, picked together.", tag: "Date idea" },
  { id: "movie-night", name: "Movie-night snack box", category: "Date treats", price: 349, emoji: "🍿", colors: "from-[#f4d9ae] via-[#f8e8d6] to-[#eddae8]", note: "For a cozy movie night after your last class." },
];

const CATEGORIES = ["Everything", "Bouquets", "Soft & cuddly", "Little gestures", "Date treats"] as const;
const CART_STORAGE_KEY = "velvetcampus-gift-ideas-v1";
const GIFT_BAG_EVENT = "velvetcampus:gift-bag-change";
let cachedGiftBag: Record<string, number> = {};
let giftBagStorageUnavailable = false;

function normalizeGiftBag(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([id, quantity]) =>
        GIFT_IDEAS.some((idea) => idea.id === id) &&
        typeof quantity === "number" &&
        Number.isInteger(quantity) &&
        quantity > 0 &&
        quantity <= 20
    )
  );
}

function readGiftBag() {
  if (typeof window === "undefined") return {};
  if (giftBagStorageUnavailable) return cachedGiftBag;
  try {
    const stored = window.localStorage.getItem(CART_STORAGE_KEY);
    cachedGiftBag = stored ? normalizeGiftBag(JSON.parse(stored)) : {};
  } catch {
    giftBagStorageUnavailable = true;
    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // Keep the in-memory gift bag available if storage is disabled.
    }
  }
  return cachedGiftBag;
}

function getGiftBagSnapshot() {
  return JSON.stringify(readGiftBag());
}

function getServerGiftBagSnapshot() {
  return "{}";
}

function subscribeToGiftBag(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener(GIFT_BAG_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(GIFT_BAG_EVENT, onChange);
  };
}

function saveGiftBag(next: Record<string, number>) {
  cachedGiftBag = next;
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(next));
  } catch {
    giftBagStorageUnavailable = true;
    // Keep the in-memory gift bag available if storage is disabled.
  }
  window.dispatchEvent(new Event(GIFT_BAG_EVENT));
}

function formatPrice(price: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(price);
}

export default function GiftsPage() {
  const { apiFetch, session } = useAuth();
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("Everything");
  const bagSnapshot = useSyncExternalStore(
    subscribeToGiftBag,
    getGiftBagSnapshot,
    getServerGiftBagSnapshot
  );
  const bag = useMemo(
    () => normalizeGiftBag(JSON.parse(bagSnapshot)),
    [bagSnapshot]
  );
  const [bagOpen, setBagOpen] = useState(false);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState("");
  const [note, setNote] = useState("");
  const [loadingMatches, setLoadingMatches] = useState(true);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!bagOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setBagOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [bagOpen]);

  useEffect(() => {
    if (!session?.onboardingComplete) return;
    let cancelled = false;
    apiFetch("/api/matches")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load your matches.");
        if (cancelled) return;
        const currentMatches = (data.matches || []) as MatchRecord[];
        setMatches(currentMatches);
        setSelectedMatchId(currentMatches[0]?.id || "");
      })
      .catch((reason) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : "Could not load your matches.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMatches(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiFetch, session?.onboardingComplete]);

  const visibleIdeas = useMemo(
    () =>
      GIFT_IDEAS.filter(
        (idea) => category === "Everything" || idea.category === category
      ),
    [category]
  );
  const cartItems = useMemo(
    () =>
      Object.entries(bag)
        .map(([id, quantity]) => ({ idea: GIFT_IDEAS.find((item) => item.id === id), quantity }))
        .filter((item): item is { idea: GiftIdea; quantity: number } => Boolean(item.idea && item.quantity > 0)),
    [bag]
  );
  const totalCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const selectedMatch = matches.find((match) => match.id === selectedMatchId);

  const addToBag = (id: string) => {
    const current = readGiftBag();
    saveGiftBag({ ...current, [id]: Math.min(20, (current[id] || 0) + 1) });
    setMessage("");
    setError("");
  };

  const setQuantity = (id: string, quantity: number) => {
    const next = { ...readGiftBag() };
    if (quantity <= 0) delete next[id];
    else next[id] = Math.min(20, quantity);
    saveGiftBag(next);
  };

  const sendGiftIdea = async () => {
    if (!selectedMatch) {
      setError("Make a match first to send them a gift idea.");
      return;
    }
    if (cartItems.length === 0) {
      setError("Add something lovely to your gift bag first.");
      return;
    }
    setSending(true);
    setError("");
    setMessage("");
    try {
      const list = cartItems
        .map(({ idea, quantity }) => `${quantity} × ${idea.name} (${formatPrice(idea.price)})`)
        .join(" · ");
      const giftNote = note.trim() ? `\n\nA little note: ${note.trim()}` : "";
      const text = `🎁 I picked out a little gift idea for us: ${list}.${giftNote}\n\nWant to make it our next campus-date treat?`;
      const response = await apiFetch("/api/messages", {
        method: "POST",
        body: JSON.stringify({ conversationId: selectedMatch.conversationId, text }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not send this gift idea.");
      saveGiftBag({});
      setNote("");
      setBagOpen(false);
      setMessage(`Your gift idea is on its way to ${selectedMatch.otherProfile?.firstName || "your match"}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not send this gift idea.");
    } finally {
      setSending(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-7">
        <section className="relative overflow-hidden rounded-[2rem] bg-[#402036] px-6 py-7 text-white shadow-[0_26px_60px_-28px_rgba(75,20,48,0.65)] sm:px-9 sm:py-9">
          <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#f3a1b2]/25 blur-3xl" />
          <div className="absolute -bottom-28 left-[45%] h-64 w-64 rounded-full bg-[#8e5d94]/30 blur-3xl" />
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-rose-100">
                <Sparkles className="h-3.5 w-3.5" /> Thoughtful little gestures
              </span>
              <h1 className="font-display mt-4 text-4xl font-semibold leading-tight sm:text-5xl">
                A little something, <span className="italic text-[#ffb7c8]">just because.</span>
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
                Flowers after class, a study buddy plushie, or a coffee date for two. Pick a sweet idea and share it with your match.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBagOpen(true)}
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-bold text-[#742444] shadow-lg hover:-translate-y-0.5"
            >
              <ShoppingBag className="h-4 w-4" /> Gift bag
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#f7e3e8] px-1 text-[11px]">{totalCount}</span>
            </button>
          </div>
        </section>

        {(message || error) && (
          <div role={error ? "alert" : "status"} className={`flex items-start gap-2 rounded-2xl border px-4 py-3 text-sm ${error ? "border-red-300/70 bg-red-50 text-red-800 dark:bg-red-950/30 dark:text-red-200" : "border-emerald-300/70 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"}`}>
            {error ? <Heart className="mt-0.5 h-4 w-4 shrink-0" /> : <Check className="mt-0.5 h-4 w-4 shrink-0" />}
            <p>{error || message}</p>
          </div>
        )}

        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Gift categories">
          {CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={category === item}
              onClick={() => setCategory(item)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${category === item ? "romantic-gradient text-white shadow-md" : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-soft-pink)]"}`}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibleIdeas.map((idea, index) => {
            const quantity = bag[idea.id] || 0;
            return (
              <motion.article
                key={idea.id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.035 }}
                className="card-surface group overflow-hidden rounded-3xl"
              >
                <div className={`relative flex aspect-[1.8/1] items-center justify-center overflow-hidden bg-gradient-to-br ${idea.colors}`}>
                  <div className="absolute left-[-2.5rem] top-[-3rem] h-40 w-40 rounded-full border border-white/40 bg-white/10" />
                  <div className="absolute bottom-[-4rem] right-[-1.5rem] h-44 w-44 rounded-full border border-white/40 bg-white/15" />
                  {idea.tag && <span className="absolute left-4 top-4 rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#784357] shadow-sm backdrop-blur">{idea.tag}</span>}
                  <span className="relative select-none text-7xl drop-shadow-[0_14px_14px_rgba(88,42,57,0.16)] transition duration-300 group-hover:scale-110" aria-hidden="true">{idea.emoji}</span>
                  <div className="absolute bottom-3 right-4 rounded-full bg-white/75 px-3 py-1 text-[10px] font-bold text-[#784357] backdrop-blur">{idea.category}</div>
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-2xl font-semibold leading-tight">{idea.name}</h2>
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">{idea.note}</p>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-[var(--accent-burgundy)]">{formatPrice(idea.price)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => addToBag(idea.id)}
                    className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition ${quantity ? "bg-[var(--bg-soft-pink)] text-[var(--accent-burgundy)]" : "romantic-gradient text-white shadow-sm hover:shadow-md"}`}
                  >
                    {quantity ? <><Check className="h-4 w-4" /> Added · {quantity} in your bag</> : <><Plus className="h-4 w-4" /> Add a little love</>}
                  </button>
                </div>
              </motion.article>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="flex items-start gap-2"><Gift className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-burgundy)]" /> A gift bag helps you share ideas with your match. The campus shop, payment, and delivery are not connected yet.</p>
          {totalCount > 0 && <button type="button" onClick={() => setBagOpen(true)} className="inline-flex shrink-0 items-center gap-2 font-bold text-[var(--accent-burgundy)]">Review gift bag <ArrowRight className="h-4 w-4" /></button>}
        </div>
      </div>

      <AnimatePresence>
        {bagOpen && (
          <motion.div
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#24111d]/55 p-0 backdrop-blur-sm sm:items-center sm:p-5"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setBagOpen(false);
            }}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="gift-bag-title"
              initial={{ y: 32, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[2rem] bg-[var(--bg-surface)] p-5 shadow-2xl sm:rounded-[2rem] sm:p-7"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent-burgundy)]">Curated with butterflies</p>
                  <h2 id="gift-bag-title" className="font-display mt-1 text-3xl font-semibold">Your gift bag</h2>
                </div>
                <button type="button" onClick={() => setBagOpen(false)} aria-label="Close gift bag" className="rounded-full border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-soft-pink)]"><X className="h-4 w-4" /></button>
              </div>

              {cartItems.length === 0 ? (
                <div className="my-6 rounded-2xl bg-[var(--bg-canvas)] px-4 py-7 text-center">
                  <ShoppingBag className="mx-auto h-7 w-7 text-[var(--accent-rose)]" />
                  <p className="mt-2 text-sm font-semibold">Your bag is waiting for something lovely.</p>
                </div>
              ) : (
                <div className="my-5 divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] px-4">
                  {cartItems.map(({ idea, quantity }) => (
                    <div key={idea.id} className="flex items-center gap-3 py-3">
                      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${idea.colors} text-2xl`} aria-hidden="true">{idea.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{idea.name}</p>
                        <p className="text-xs text-[var(--text-muted)]">{formatPrice(idea.price)}</p>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-xl bg-[var(--bg-canvas)] p-1">
                        <button type="button" onClick={() => setQuantity(idea.id, quantity - 1)} aria-label={`Remove one ${idea.name}`} className="rounded-lg p-1.5 hover:bg-[var(--bg-soft-pink)]"><Minus className="h-3.5 w-3.5" /></button>
                        <span className="w-5 text-center text-xs font-bold">{quantity}</span>
                        <button type="button" onClick={() => setQuantity(idea.id, quantity + 1)} aria-label={`Add one ${idea.name}`} className="rounded-lg p-1.5 hover:bg-[var(--bg-soft-pink)]"><Plus className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                  ))}
                  <div className="flex justify-between py-3 text-sm font-bold">
                    <span>Gift idea total</span>
                    <span>{formatPrice(cartItems.reduce((sum, item) => sum + item.idea.price * item.quantity, 0))}</span>
                  </div>
                </div>
              )}

              <label htmlFor="gift-match" className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">Share with</label>
              <select
                id="gift-match"
                value={selectedMatchId}
                onChange={(event) => setSelectedMatchId(event.target.value)}
                disabled={loadingMatches || matches.length === 0}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-rose)]"
              >
                {loadingMatches ? <option value="">Loading matches…</option> : matches.length === 0 ? <option value="">No active matches yet</option> : matches.map((match) => <option key={match.id} value={match.id}>{match.otherProfile?.firstName || "Your match"}</option>)}
              </select>
              <label htmlFor="gift-note" className="mb-1.5 mt-4 block text-xs font-bold text-[var(--text-secondary)]">Add a little note <span className="font-normal text-[var(--text-muted)]">(optional)</span></label>
              <textarea
                id="gift-note"
                value={note}
                onChange={(event) => setNote(event.target.value.slice(0, 220))}
                placeholder="Thought this would make you smile…"
                rows={3}
                className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent-rose)]"
              />
              {matches.length === 0 && !loadingMatches && <p className="mt-2 text-xs text-[var(--text-muted)]">You’ll be able to share gift ideas once you make a mutual match.</p>}
              <button
                type="button"
                onClick={sendGiftIdea}
                disabled={sending || cartItems.length === 0 || !selectedMatch}
                className="romantic-gradient mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-bold text-white shadow-md disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? "Sending your idea…" : <><Heart className="h-4 w-4 fill-current" /> Send as a gift idea</>}
              </button>
              <p className="mt-3 text-center text-[11px] leading-relaxed text-[var(--text-muted)]">This sends a chat message only. No payment or delivery is placed.</p>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  );
}
