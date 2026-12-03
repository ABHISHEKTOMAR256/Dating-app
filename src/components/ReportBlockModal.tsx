"use client";

import { useState } from "react";
import { ShieldAlert, X } from "lucide-react";
import { REPORT_REASONS } from "@/lib/constants";
import { useAuth } from "@/context/AuthContext";

export function ReportBlockModal({
  open,
  targetUid,
  targetName,
  onClose,
  onActionComplete,
}: {
  open: boolean;
  targetUid: string;
  targetName: string;
  onClose: () => void;
  onActionComplete?: () => void;
}) {
  const { apiFetch } = useAuth();
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleReport = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          reportedUid: targetUid,
          reason,
          details,
          alsoBlock,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not submit report.");
      onActionComplete?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to submit report.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleBlockOnly = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch("/api/blocks", {
        method: "POST",
        body: JSON.stringify({ targetUid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not block user.");
      onActionComplete?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to block user.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
      <div className="card-surface w-full max-w-md rounded-3xl p-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-[var(--bg-soft-pink)] p-2 text-[var(--accent-burgundy)]">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold">
                Safety & Moderation: {targetName}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Reports are confidentially reviewed by campus moderators.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-lavender)]/40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Reason for report
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Additional context (optional)
            </label>
            <textarea
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share what happened so moderators can act quickly..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={alsoBlock}
              onChange={(e) => setAlsoBlock(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--accent-burgundy)]"
            />
            Also block {targetName} immediately
          </label>

          {error && (
            <p className="rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2 pt-1 sm:flex-row">
            <button
              type="button"
              disabled={submitting}
              onClick={handleReport}
              className="romantic-gradient flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
            >
              {submitting ? "Submitting..." : "Submit Report"}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleBlockOnly}
              className="rounded-xl border border-[var(--border-subtle)] px-4 py-2.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-soft-pink)]/40 disabled:opacity-50"
            >
              Block Only
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
