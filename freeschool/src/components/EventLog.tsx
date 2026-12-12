"use client";
import { ArrowDown, ArrowUp, Bell, Settings2 } from "lucide-react";
import { relativeTime, clockTime } from "@/lib/client";
import type { EventKind, RoomEvent } from "@/lib/types";
import { SectionTitle, cx } from "./ui";

const KIND: Record<EventKind, { icon: typeof Bell; className: string; label: string }> = {
  low: { icon: ArrowDown, className: "bg-low-soft text-low", label: "Za mało" },
  high: { icon: ArrowUp, className: "bg-high-soft text-high", label: "Za dużo" },
  action: { icon: Settings2, className: "bg-gold-soft text-gold-deep", label: "Akcja" },
  info: { icon: Bell, className: "bg-paper-deep text-ink", label: "Informacja" },
};

export function EventLog({ events, now, title = "Dziennik zdarzeń" }: { events: RoomEvent[]; now: number; title?: string }) {
  return (
    <section className="border-b border-line p-5 last:border-b-0">
      <SectionTitle aside={<span className="text-sm text-ink-faint">ostatnie {events.length}</span>}>{title}</SectionTitle>
      {events.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-faint">Cisza i spokój – jeszcze żadnych zdarzeń.</p>
      ) : (
        <ol className="divide-y divide-line/70" aria-live="polite">
          {events.map((e) => {
            const k = KIND[e.kind];
            const Icon = k.icon;
            return (
              <li key={e.id} className="flex items-start gap-3 py-2.5 animate-rise">
                <span className={cx("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full", k.className)} title={k.label}>
                  <Icon className="size-4" aria-hidden />
                  <span className="sr-only">{k.label}</span>
                </span>
                <p className="min-w-0 flex-1 text-[15px] leading-snug text-ink">
                  {e.message}
                  {e.notified && <span className="ml-1.5 text-xs text-ink-faint">· Slack</span>}
                </p>
                <time dateTime={e.created_at} title={clockTime(e.created_at)} className="shrink-0 pt-0.5 text-xs tabular text-ink-faint">
                  {relativeTime(e.created_at, now)}
                </time>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
