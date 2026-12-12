import type { ReactNode } from "react";
import type { Status } from "@/lib/metrics";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Card({
  children,
  className,
  as: As = "section",
  tone = "default",
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "article";
  tone?: "default" | "low" | "high";
}) {
  return (
    <As
      className={cx(
        "rounded-xl border shadow-[0_1px_2px_rgb(23_24_26/0.04)]",
        tone === "default" && "border-line bg-card",
        tone === "low" && "border-low/50 bg-low-wash",
        tone === "high" && "border-high/50 bg-high-wash",
        className,
      )}
    >
      {children}
    </As>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-serif text-xl font-semibold text-ink">{children}</h2>
      {aside}
    </div>
  );
}

export const STATUS_TEXT: Record<Status, string> = {
  low: "text-low",
  ok: "text-gold-deep",
  high: "text-high",
};

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-xl bg-paper-deep/80", className)} />;
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
  label,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-line bg-paper-deep p-0.5">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={cx(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50",
              active ? "bg-card text-ink shadow-sm ring-1 ring-line" : "text-ink-soft hover:text-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50",
        checked ? "border-ink bg-ink" : "border-line bg-paper-deep",
      )}
    >
      <span
        className={cx(
          "inline-block size-5 rounded-full bg-card shadow transition-transform",
          checked ? "translate-x-6" : "translate-x-1",
        )}
      />
    </button>
  );
}

export function Button({
  children,
  onClick,
  variant = "ghost",
  disabled,
  type = "button",
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "gold";
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-ink text-card hover:bg-ink/85",
        variant === "gold" && "bg-gold text-ink hover:bg-gold/85",
        variant === "ghost" && "border border-line bg-card text-ink hover:border-ink-faint",
        className,
      )}
    >
      {children}
    </button>
  );
}
