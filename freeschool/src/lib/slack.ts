import "server-only";
import { appUrl } from "./env";
import { METRICS, formatValue, statusText } from "./metrics";
import type { RoomReportSummary } from "./report";

// Block Kit – minimalne typy, których używamy
export type SlackBlock =
  | { type: "header"; text: { type: "plain_text"; text: string; emoji?: boolean } }
  | {
      type: "section";
      text?: { type: "mrkdwn"; text: string };
      fields?: { type: "mrkdwn"; text: string }[];
    }
  | { type: "context"; elements: { type: "mrkdwn"; text: string }[] }
  | { type: "divider" }
  | {
      type: "actions";
      elements: { type: "button"; text: { type: "plain_text"; text: string }; url: string }[];
    };

export interface SlackResult {
  sent: boolean;
  skipped?: boolean;
  error?: string;
}

/**
 * Wysyła wiadomość przez Incoming Webhook. Bez SLACK_WEBHOOK_URL nic nie robi.
 */
export async function sendSlack(text: string, blocks?: SlackBlock[]): Promise<SlackResult> {
  const url = process.env.SLACK_WEBHOOK_URL;
  if (!url) return { sent: false, skipped: true };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, blocks }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("[slack]", res.status, body);
      return { sent: false, error: `Slack ${res.status}: ${body}` };
    }
    return { sent: true };
  } catch (err) {
    console.error("[slack]", err);
    return { sent: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function panelButton(): SlackBlock {
  return {
    type: "actions",
    elements: [{ type: "button", text: { type: "plain_text", text: "Otwórz panel" }, url: `${appUrl()}/dashboard` }],
  };
}

export interface AlertItem {
  /** Pełny komunikat zdarzenia, np. „Hałas: Za głośno (82 dB)” */
  message: string;
  /** Krótko, do podglądu powiadomienia, np. „Za głośno” */
  headline: string;
  /** Co zrobić, np. „Sprawdź, co się dzieje w sali.” */
  advice: string | null;
}

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** Alert: ⚠️ + nazwa sali + lista problemów z podpowiedzią + link do panelu */
export function alertMessage(roomName: string, items: AlertItem[], extra: string[] = []) {
  // tekst podglądu (powiadomienie na telefonie): przy jednym problemie od razu z podpowiedzią
  const first = items[0];
  const text =
    items.length === 1 && first.advice
      ? `⚠️ ${roomName}: ${first.headline} – ${lowerFirst(first.advice)}`
      : `⚠️ ${roomName}: ${items.map((i) => i.headline).join(", ")}`;

  const lines = items.map((i) => `• *${i.message}*${i.advice ? `\n      ${i.advice}` : ""}`);
  lines.push(...extra.map((e) => `• ${e}`));

  const blocks: SlackBlock[] = [
    { type: "section", text: { type: "mrkdwn", text: `⚠️ *${roomName}* – sala wychodzi z równowagi` } },
    { type: "section", text: { type: "mrkdwn", text: lines.join("\n") } },
    panelButton(),
  ];
  return { text, blocks };
}

function okEmoji(okPct: number): string {
  if (okPct >= 90) return "🟢";
  if (okPct >= 60) return "🟡";
  return "🔴";
}

function pct(n: number): string {
  return `${n.toLocaleString("pl-PL", { maximumFractionDigits: 0 })}%`;
}

/** Raport: header, indeks równowagi, pola per metryka (maks. 10 pól na sekcję) */
export function reportMessage(r: RoomReportSummary) {
  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleString("pl-PL", {
      timeZone: "Europe/Warsaw",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

  const balanceText = r.balance === null ? "brak danych" : pct(r.balance);
  const text = `📊 Raport równowagi – ${r.room_name}: ${balanceText}`;

  const fields = r.metrics.map((m) => {
    const meta = METRICS[m.key];
    let line = `${okEmoji(m.ok_pct)} *${meta.label}*\nśr. ${formatValue(m.key, m.avg)} · ${pct(m.ok_pct)} w normie`;
    if (m.dominant) {
      line += `\n${m.dominant === "low" ? "↓" : "↑"} ${statusText(m.key, m.dominant)} (${pct(m.dominant_pct)})`;
    }
    return { type: "mrkdwn" as const, text: line };
  });

  const blocks: SlackBlock[] = [
    { type: "header", text: { type: "plain_text", text: `📊 Raport równowagi – ${r.room_name}`, emoji: true } },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `⚖️ *Indeks równowagi: ${balanceText}*\nŚredni odsetek czasu w złotym środku dla wszystkich wag.`,
      },
    },
    {
      type: "context",
      elements: [
        {
          type: "mrkdwn",
          text: `${fmtDate(r.from)} – ${fmtDate(r.to)} (${r.hours} h) · alerty: *${r.alerts}*`,
        },
      ],
    },
    { type: "divider" },
  ];

  if (fields.length === 0) {
    blocks.push({ type: "section", text: { type: "mrkdwn", text: "_Brak odczytów w tym okresie._" } });
  }
  for (let i = 0; i < fields.length; i += 10) {
    blocks.push({ type: "section", fields: fields.slice(i, i + 10) });
  }
  blocks.push(panelButton());

  return { text, blocks };
}
