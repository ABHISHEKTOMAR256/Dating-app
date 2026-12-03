"use client";

import { useRef, useState } from "react";
import { ImagePlus, Mic, Plus, Search, Square, Trash2, Type } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { compressImageForUpload } from "@/lib/client/image-compress";
import {
  PROMPT_CATEGORIES,
  PROMPTS_CATALOG,
  type PromptCategory,
} from "@/lib/prompts-catalog";
import { photoProxyUrl } from "@/lib/server/sanitize";
import type { PromptAnswer } from "@/lib/types";

export function PromptSelector({
  prompts,
  onChange,
  maxPrompts = 5,
}: {
  prompts: PromptAnswer[];
  onChange: (next: PromptAnswer[]) => void;
  maxPrompts?: number;
}) {
  const { apiFetch } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState<
    PromptCategory | "All"
  >("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [recordingIndex, setRecordingIndex] = useState<number | null>(null);
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const filteredCatalog = PROMPTS_CATALOG.filter((p) => {
    if (selectedCategory !== "All" && p.category !== selectedCategory) {
      return false;
    }
    if (
      searchTerm.trim() &&
      !p.text.toLowerCase().includes(searchTerm.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const updatePrompt = (index: number, patch: Partial<PromptAnswer>) => {
    const next = prompts.map((item, i) =>
      i === index ? { ...item, ...patch } : item
    );
    onChange(next);
  };

  const addPromptSlot = () => {
    if (prompts.length >= maxPrompts) return;
    const used = new Set(prompts.map((p) => p.prompt));
    const nextChoice =
      PROMPTS_CATALOG.find((p) => !used.has(p.text))?.text ||
      PROMPTS_CATALOG[0].text;
    onChange([
      ...prompts,
      { prompt: nextChoice, answer: "", answerType: "text" },
    ]);
  };

  const removePromptSlot = (index: number) => {
    if (prompts.length <= 3) return;
    onChange(prompts.filter((_, i) => i !== index));
  };

  const handlePhotoUpload = async (
    index: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingIndex(index);
    setError(null);
    try {
      const prepared = await compressImageForUpload(file);
      const formData = new FormData();
      formData.append("file", prepared);
      formData.append("kind", "photo");
      const res = await apiFetch("/api/media", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not upload prompt photo.");
      updatePrompt(index, {
        answerType: "photo",
        mediaPath: data.storagePath,
        answer: prompts[index]?.answer || "Photo story",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingIndex(null);
    }
  };

  const toggleVoiceRecording = async (index: number) => {
    if (recordingIndex === index && recorderRef.current) {
      recorderRef.current.stop();
      setRecordingIndex(null);
      return;
    }

    setError(null);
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
        const file = new File([blob], "voice-prompt.webm", {
          type: "audio/webm",
        });
        setUploadingIndex(index);
        try {
          const formData = new FormData();
          formData.append("file", file);
          formData.append("kind", "voice");
          const res = await apiFetch("/api/media", {
            method: "POST",
            body: formData,
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Voice upload failed.");
          updatePrompt(index, {
            answerType: "voice",
            mediaPath: data.storagePath,
            answer: prompts[index]?.answer || "Voice prompt recording",
          });
        } catch (err) {
          setError(err instanceof Error ? err.message : "Voice upload failed.");
        } finally {
          setUploadingIndex(null);
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecordingIndex(index);
      setTimeout(() => {
        if (recorder.state === "recording") {
          recorder.stop();
          setRecordingIndex(null);
        }
      }, 20000);
    } catch {
      setError("Microphone permission is needed to record a voice prompt.");
    }
  };

  return (
    <div className="space-y-4">
      {/* Category Filter & Search over 150+ Prompts */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={`Search ${PROMPTS_CATALOG.length}+ prompts (e.g. delulu, coffee, attendance)...`}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-xs focus:border-[var(--accent-burgundy)] focus:outline-none"
          />
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory("All")}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              selectedCategory === "All"
                ? "bg-[var(--accent-burgundy)] text-white"
                : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            All ({PROMPTS_CATALOG.length})
          </button>
          {PROMPT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                selectedCategory === cat
                  ? "bg-[var(--accent-burgundy)] text-white"
                  : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {prompts.map((current, index) => {
        const usedElsewhere = new Set(
          prompts.filter((_, i) => i !== index).map((p) => p.prompt)
        );
        const answerType = current.answerType || "text";
        const optionsForSelect = filteredCatalog.some(
          (p) => p.text === current.prompt
        )
          ? filteredCatalog
          : [
              { id: "current", category: "First Date Prompts" as PromptCategory, text: current.prompt },
              ...filteredCatalog,
            ];

        return (
          <div
            key={index}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4"
          >
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-burgundy)]">
                Prompt {index + 1}
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => updatePrompt(index, { answerType: "text" })}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold ${
                    answerType === "text"
                      ? "bg-[var(--accent-burgundy)] text-white"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  <Type className="h-3 w-3" />
                  Text
                </button>
                <label
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold ${
                    answerType === "photo"
                      ? "bg-[var(--accent-burgundy)] text-white"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  <ImagePlus className="h-3 w-3" />
                  Photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => handlePhotoUpload(index, e)}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => toggleVoiceRecording(index)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold ${
                    recordingIndex === index
                      ? "bg-red-600 text-white"
                      : answerType === "voice"
                      ? "bg-[var(--accent-burgundy)] text-white"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  {recordingIndex === index ? (
                    <>
                      <Square className="h-3 w-3" />
                      Stop
                    </>
                  ) : (
                    <>
                      <Mic className="h-3 w-3" />
                      Voice
                    </>
                  )}
                </button>
                {prompts.length > 3 && (
                  <button
                    type="button"
                    onClick={() => removePromptSlot(index)}
                    className="rounded-lg p-1 text-[var(--text-muted)] hover:text-red-500"
                    title="Remove prompt"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <select
              value={current.prompt}
              onChange={(e) => updatePrompt(index, { prompt: e.target.value })}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm font-medium focus:border-[var(--accent-burgundy)] focus:outline-none"
            >
              {optionsForSelect.map((item) => (
                <option
                  key={item.id + item.text}
                  value={item.text}
                  disabled={usedElsewhere.has(item.text)}
                >
                  {item.text}
                </option>
              ))}
            </select>

            {uploadingIndex === index && (
              <p className="mt-2 text-xs text-[var(--accent-burgundy)]">
                Uploading media...
              </p>
            )}

            {answerType === "photo" && current.mediaPath && (
              <div className="mt-2.5 overflow-hidden rounded-xl border border-[var(--border-subtle)]">
                <img
                  src={photoProxyUrl(current.mediaPath)}
                  alt="Prompt attachment"
                  className="max-h-48 w-full object-cover"
                />
              </div>
            )}

            {answerType === "voice" && current.mediaPath && (
              <audio
                controls
                src={photoProxyUrl(current.mediaPath)}
                className="mt-2.5 w-full"
              />
            )}

            <textarea
              rows={2}
              maxLength={260}
              value={current.answer}
              onChange={(e) => updatePrompt(index, { answer: e.target.value })}
              placeholder={
                answerType === "text"
                  ? "Write an authentic, specific answer..."
                  : "Add a short caption..."
              }
              className="mt-2.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
            />
          </div>
        );
      })}

      {prompts.length < maxPrompts && (
        <button
          type="button"
          onClick={addPromptSlot}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--border-subtle)] py-2.5 text-xs font-semibold text-[var(--accent-burgundy)] hover:border-[var(--accent-burgundy)]"
        >
          <Plus className="h-4 w-4" />
          Add Another Prompt ({prompts.length}/{maxPrompts})
        </button>
      )}

      {error && (
        <p className="rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
