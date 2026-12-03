"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";

interface PasswordInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  showLeadingLock?: boolean;
  inputClassName?: string;
}

/**
 * Reusable password input with an accessible Show/Hide password eye toggle.
 */
export function PasswordInput({
  showLeadingLock = true,
  inputClassName,
  className,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  const baseClass =
    inputClassName ||
    `w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] py-3 ${
      showLeadingLock ? "pl-10" : "pl-4"
    } pr-11 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none`;

  return (
    <div className={`relative ${className || ""}`}>
      {showLeadingLock && (
        <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
      )}
      <input
        {...props}
        type={visible ? "text" : "password"}
        className={baseClass}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        title={visible ? "Hide password" : "Show password"}
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
