import { useState } from "react";

interface DecimalCmInputProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  ariaLabel?: string;
  className?: string;
  inputRef?: (el: HTMLInputElement | null) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  onCommit: (nextValue: number) => void;
}

export function roundCmValue(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatCmValue(value: number): string {
  const rounded = roundCmValue(value);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(".", ",");
}

export function parseDecimalCm(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");
  if (!normalized || normalized === "-" || normalized === ".") return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function DecimalCmInput({
  value,
  min,
  max,
  step = 0.5,
  ariaLabel,
  className = "",
  inputRef,
  onFocus,
  onBlur,
  onCommit,
}: DecimalCmInputProps) {
  const [draft, setDraft] = useState<string | null>(null);

  const commitValue = (rawStr: string) => {
    const parsed = parseDecimalCm(rawStr);
    if (parsed !== null) {
      const clamped = Math.max(min, Math.min(max, roundCmValue(parsed)));
      if (clamped !== value) {
        onCommit(clamped);
      }
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      value={draft !== null ? draft : formatCmValue(value)}
      onFocus={(e) => {
        setDraft(formatCmValue(value));
        onFocus?.();
        requestAnimationFrame(() => e.target.select());
      }}
      onChange={(e) => {
        const nextText = e.target.value;
        // Allow digits, optional leading minus (for coordinates), and one comma or dot
        if (!/^-?\d*[.,]?\d*$/.test(nextText)) return;
        setDraft(nextText);

        // Live-update 3D preview whenever the partial input is already a valid in-range number
        if (!nextText.endsWith(",") && !nextText.endsWith(".")) {
          const parsed = parseDecimalCm(nextText);
          if (parsed !== null && parsed >= min && parsed <= max) {
            onCommit(roundCmValue(parsed));
          }
        }
      }}
      onBlur={() => {
        if (draft !== null) {
          commitValue(draft);
        }
        setDraft(null);
        onBlur?.();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (draft !== null) commitValue(draft);
          setDraft(null);
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          e.preventDefault();
          setDraft(null);
          e.currentTarget.blur();
        } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          const delta = (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 5 : step);
          const current =
            (draft !== null ? parseDecimalCm(draft) : null) ?? value;
          const next = Math.max(min, Math.min(max, roundCmValue(current + delta)));
          onCommit(next);
          setDraft(formatCmValue(next));
        }
      }}
      className={className}
    />
  );
}
