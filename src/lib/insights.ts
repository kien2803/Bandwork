import { db } from "@/lib/db";
import {
  categoryLabel,
  drillHref,
  type ErrorCategory,
} from "@/lib/errors";
import { getNextUp } from "@/lib/practice";

// Turns ErrorEntry + ErrorOccurrence rows into the summaries the notebook
// and dashboard render: per-category totals, weekly trends, per-kind error
// frequency, recurring entries and practice recommendations.
//
// The pure parts (analyseErrors, recommendNext, insightSentence) take plain
// row-shaped inputs so they are unit-testable without a database.

export interface EntryRow {
  id: number;
  sig: string;
  category: string;
  title: string;
  module: string;
  kind: string;
  refId: number | null;
  excerpt: string | null;
  note: string | null;
  occurrences: number;
  resolved: boolean;
  reviewedAt: Date | null;
  lastSeenAt: Date;
  createdAt: Date;
  events: { createdAt: Date }[];
}

const WEEK = 7 * 86400000;

export type EntryStatus = "open" | "reviewed" | "resolved";

export function entryStatus(e: {
  resolved: boolean;
  reviewedAt: Date | null;
}): EntryStatus {
  if (e.resolved) return "resolved";
  if (e.reviewedAt) return "reviewed";
  return "open";
}

export function relDay(d: Date, now = new Date()): string {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - day.getTime()) / 86400000);
  if (diff === 0) return "today";
  if (diff === 1) return "yesterday";
  return `${diff} days ago`;
}

// --- Analysis ---------------------------------------------------------------

export type Trend = "rising" | "falling" | "steady" | "quiet";

export interface CategoryStat {
  category: string;
  label: string;
  entries: number;
  open: number; // unresolved entries
  occurrences: number;
  thisWeek: number;
  lastWeek: number;
  trend: Trend;
  /** drills that could have produced these errors — the honest denominator */
  drills: number;
  modules: string[];
}

export interface WeaknessAnalysis {
  totalEntries: number;
  totalOccurrences: number;
  open: number;
  reviewed: number;
  resolved: number;
  thisWeek: number;
  lastWeek: number;
  categories: CategoryStat[];
  /** distinct entries sorted by occurrences — "most repeated mistakes" */
  repeated: EntryRow[];
  /** entries that deserve attention first: unresolved, frequent, recent */
  priority: EntryRow[];
  /** module with the most unresolved occurrences */
  hotspotModule: { module: string; open: number } | null;
  /** open occurrences per module, most first */
  byModule: { module: string; open: number; total: number }[];
}

function weeklyCounts(dates: Date[], now: number) {
  const weekAgo = now - WEEK;
  const twoWeeksAgo = now - 2 * WEEK;
  let thisWeek = 0;
  let lastWeek = 0;
  for (const d of dates) {
    const t = d.getTime();
    if (t >= weekAgo) thisWeek++;
    else if (t >= twoWeeksAgo) lastWeek++;
  }
  return { thisWeek, lastWeek };
}

function trendOf(thisWeek: number, lastWeek: number): Trend {
  if (thisWeek === 0) return "quiet";
  if (lastWeek === 0) return "rising";
  if (thisWeek > lastWeek) return "rising";
  if (thisWeek < lastWeek) return "falling";
  return "steady";
}

/** Pure aggregation over entry rows. `drillsByKind` counts attempts per
    exercise kind, used to express frequency honestly ("6 errors across 9
    dictation drills") instead of bare counts. */
export function analyseErrors(
  entries: EntryRow[],
  drillsByKind: Record<string, number>,
  now = Date.now(),
): WeaknessAnalysis {
  const byCat = new Map<string, EntryRow[]>();
  let totalOccurrences = 0;
  let open = 0;
  let reviewed = 0;
  let resolved = 0;
  const openByModule = new Map<string, number>();
  const weekDates: Date[] = [];

  for (const e of entries) {
    totalOccurrences += e.occurrences;
    if (e.resolved) resolved++;
    else if (e.reviewedAt) reviewed++;
    else open++;
    if (!e.resolved) {
      openByModule.set(
        e.module,
        (openByModule.get(e.module) ?? 0) + e.occurrences,
      );
    }
    const list = byCat.get(e.category) ?? [];
    list.push(e);
    byCat.set(e.category, list);
    for (const ev of e.events) weekDates.push(ev.createdAt);
  }

  const { thisWeek, lastWeek } = weeklyCounts(weekDates, now);

  const categories: CategoryStat[] = [...byCat.entries()].map(
    ([category, list]) => {
      const dates = list.flatMap((e) => e.events.map((ev) => ev.createdAt));
      const w = weeklyCounts(dates, now);
      const kinds = new Set(list.map((e) => e.kind));
      const drills = [...kinds].reduce(
        (n, k) => n + (drillsByKind[k] ?? 0),
        0,
      );
      return {
        category,
        label: categoryLabel(category),
        entries: list.length,
        open: list.filter((e) => !e.resolved).length,
        occurrences: list.reduce((n, e) => n + e.occurrences, 0),
        thisWeek: w.thisWeek,
        lastWeek: w.lastWeek,
        trend: trendOf(w.thisWeek, w.lastWeek),
        drills,
        modules: [...new Set(list.map((e) => e.module))],
      };
    },
  );
  categories.sort(
    (a, b) => b.occurrences - a.occurrences || b.open - a.open,
  );

  const repeated = [...entries]
    .filter((e) => e.occurrences > 1)
    .sort((a, b) => b.occurrences - a.occurrences || +b.lastSeenAt - +a.lastSeenAt)
    .slice(0, 5);

  const priority = [...entries]
    .filter((e) => !e.resolved)
    .sort(
      (a, b) =>
        b.occurrences - a.occurrences || +b.lastSeenAt - +a.lastSeenAt,
    )
    .slice(0, 3);

  let hotspotModule: WeaknessAnalysis["hotspotModule"] = null;
  for (const [module, n] of openByModule) {
    if (!hotspotModule || n > hotspotModule.open)
      hotspotModule = { module, open: n };
  }
  const totalByModule = new Map<string, number>();
  for (const e of entries)
    totalByModule.set(
      e.module,
      (totalByModule.get(e.module) ?? 0) + e.occurrences,
    );
  const byModule = [...totalByModule.entries()]
    .map(([module, total]) => ({
      module,
      open: openByModule.get(module) ?? 0,
      total,
    }))
    .sort((a, b) => b.total - a.total);

  return {
    totalEntries: entries.length,
    totalOccurrences,
    open,
    reviewed,
    resolved,
    thisWeek,
    lastWeek,
    categories,
    repeated,
    priority,
    hotspotModule,
    byModule,
  };
}

// --- Recommendations --------------------------------------------------------

export interface Recommendation {
  category: string;
  categoryLabelText: string;
  title: string;
  why: string;
  action: string;
  href: string;
}

/** A next practice to do, derived from the learner's open entries. Only
    ever links to exercises/pages that exist (entry.refId or module hub). */
export function recommendNext(
  analysis: WeaknessAnalysis,
  fallback: { href: string; label: string; module: string } | null,
): Recommendation[] {
  const recs: Recommendation[] = [];

  for (const e of analysis.priority) {
    const cat = e.category as ErrorCategory;
    const label = categoryLabel(e.category);
    const href = drillHref(e.kind, e.refId, e.module);
    const times =
      e.occurrences === 1 ? "once" : `${e.occurrences} times`;

    let why: string;
    let action: string;
    switch (cat) {
      case "paraphrasing":
        why = `Your paraphrases kept too much original wording ${times} — most recently ${relDay(e.lastSeenAt)}.`;
        action = "Practise rebuilding the sentence structure";
        break;
      case "grammar":
        why = `“${e.title}” has been recorded ${times} and is still unresolved.`;
        action =
          e.kind === "errorfix"
            ? "Review the correction and retry the drill"
            : "Review the missed words, then redo the drill";
        break;
      case "vocabulary":
        why = `You haven't locked in this word pair — missed ${times}.`;
        action = "Review the words, then try the exercise again";
        break;
      case "listening":
        why = `These words slipped past your ear ${times}.`;
        action = "Replay the clip slowly and listen for them";
        break;
      case "reading":
        why = `This paraphrase tripped you up ${times}.`;
        action = "Compare the options against the original again";
        break;
      case "fluency":
      case "pronunciation":
        why = `You rated your ${label.toLowerCase()} “Needs work” ${times}.`;
        action = "Shadow the model answer again, sentence by sentence";
        break;
      default:
        why = `Recorded ${times}, still unresolved — last seen ${relDay(e.lastSeenAt)}.`;
        action = "Review it, then practise";
    }

    recs.push({
      category: e.category,
      categoryLabelText: label,
      title: e.title,
      why,
      action,
      href,
    });
  }

  if (recs.length === 0 && fallback) {
    recs.push({
      category: "baseline",
      categoryLabelText: "Getting started",
      title: fallback.label,
      why: analysis.totalEntries === 0
        ? "No errors recorded yet — more practice is needed before your weak spots become clear."
        : "Everything recorded so far is resolved. Keep building the picture.",
      action: "Do this drill next",
      href: fallback.href,
    });
  }

  return recs;
}

/** One honest sentence for the dashboard, computed from real numbers only. */
export function insightSentence(a: WeaknessAnalysis): string | null {
  if (a.totalEntries === 0) return null;
  const top = a.categories[0];
  if (!top) return null;
  const openPart =
    top.open === 0
      ? "all reviewed or resolved"
      : `${top.open} of ${top.entries} still unresolved`;
  let s = `${top.label} is your most frequently recorded weakness — ${top.occurrences} occurrence${top.occurrences === 1 ? "" : "s"} across ${top.entries} error${top.entries === 1 ? "" : "s"}, ${openPart}.`;
  if (a.thisWeek === 0 && a.lastWeek > 0) {
    s += " Nothing recorded this week — a quieter stretch.";
  } else if (a.thisWeek > a.lastWeek && a.lastWeek > 0) {
    s += ` Errors are up this week (${a.thisWeek} vs ${a.lastWeek} last week).`;
  } else if (a.lastWeek > a.thisWeek && a.lastWeek > 0) {
    s += ` Fewer errors this week than last (${a.thisWeek} vs ${a.lastWeek}).`;
  }
  return s;
}

// --- DB loaders -------------------------------------------------------------

export async function getNotebookData(): Promise<{
  entries: EntryRow[];
  analysis: WeaknessAnalysis;
}> {
  const [entries, drills] = await Promise.all([
    db.errorEntry.findMany({
      include: {
        events: { orderBy: { createdAt: "desc" }, take: 60, select: { createdAt: true } },
      },
      orderBy: { lastSeenAt: "desc" },
    }),
    db.attempt.groupBy({ by: ["kind"], _count: { _all: true } }),
  ]);
  const drillsByKind = Object.fromEntries(
    drills.map((d) => [d.kind, d._count._all]),
  );
  return { entries, analysis: analyseErrors(entries, drillsByKind) };
}

export interface DashboardInsights {
  analysis: WeaknessAnalysis;
  insight: string | null;
  recommendations: Recommendation[];
}

export async function getDashboardInsights(): Promise<DashboardInsights> {
  // Fallback practice when there is nothing to work on yet: reuse the same
  // "first unfinished exercise per module" rule as the dashboard.
  const [{ analysis }, nextUp] = await Promise.all([
    getNotebookData(),
    getNextUp(),
  ]);
  const next = nextUp[0] ?? null;

  return {
    analysis,
    insight: insightSentence(analysis),
    recommendations: recommendNext(
      analysis,
      next
        ? { href: next.href, label: next.label, module: next.module }
        : null,
    ),
  };
}
