import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Panel, PanelTitle } from "@/components/panel";
import { NotebookBrowser, type NotebookEntryVM } from "@/components/notebook/browser";
import {
  entryStatus,
  getNotebookData,
  relDay,
  type Trend,
} from "@/lib/insights";
import { categoryLabel, drillHref } from "@/lib/errors";
import { KIND_NOUN, type Kind } from "@/lib/practice";
import { cn } from "@/lib/utils";

const MODULE_LABEL: Record<string, string> = {
  writing: "Writing",
  reading: "Reading",
  listening: "Listening",
  speaking: "Speaking",
};

const TREND_STYLE: Record<Trend, { label: string; cls: string }> = {
  rising: { label: "↑ this week", cls: "text-[#92400e]" },
  steady: { label: "steady", cls: "text-muted-foreground" },
  falling: { label: "↓ this week", cls: "text-positive" },
  quiet: { label: "quiet this week", cls: "text-muted-foreground" },
};

export default async function NotebookPage() {
  const { entries, analysis } = await getNotebookData();

  const vms: NotebookEntryVM[] = entries.map((e) => ({
    id: e.id,
    category: e.category,
    categoryLabel: categoryLabel(e.category),
    title: e.title,
    module: e.module,
    kindLabel: KIND_NOUN[e.kind as Kind] ?? e.kind,
    excerpt: e.excerpt,
    note: e.note,
    occurrences: e.occurrences,
    status: entryStatus(e),
    firstSeen: e.createdAt.toISOString(),
    lastSeen: e.lastSeenAt.toISOString(),
    reviewedAt: e.reviewedAt?.toISOString() ?? null,
    href: drillHref(e.kind, e.refId, e.module),
  }));

  const stats = [
    { label: "Open errors", value: analysis.open },
    { label: "Reviewed", value: analysis.reviewed },
    { label: "Resolved", value: analysis.resolved },
    { label: "This week", value: analysis.thisWeek },
  ];

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 pb-10 pt-6 md:px-6 md:pt-8">
      <h1 className="text-2xl font-semibold tracking-[-0.01em]">
        Error notebook
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Every mistake the app catches, deduplicated and tracked over time —
        what you get wrong, how often, and what to do about it.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((t) => (
          <div key={t.label} className="rounded-[18px] bg-panel p-4">
            <p className="text-xs text-muted-foreground">{t.label}</p>
            <p className="num mt-1 text-2xl font-medium tracking-[-0.01em]">
              {t.value}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-5">
        {/* Weakness analysis */}
        <Panel className="lg:col-span-2">
          <PanelTitle>Where your errors cluster</PanelTitle>
          {analysis.categories.length === 0 ? (
            <p className="mt-3 rounded-lg border border-dashed border-input px-4 py-3 text-[13px] text-muted-foreground">
              Not enough practice data yet. Once you do some drills, this
              panel shows which categories your mistakes fall into.
            </p>
          ) : (
            <>
              <div className="mt-3 flex flex-col">
                {analysis.categories.slice(0, 5).map((c) => (
                  <div
                    key={c.category}
                    className="border-b border-rule py-2.5 last:border-0"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm font-medium text-foreground">
                        {c.label}
                      </p>
                      <span
                        className={cn(
                          "num shrink-0 text-xs",
                          TREND_STYLE[c.trend].cls,
                        )}
                      >
                        {TREND_STYLE[c.trend].label}
                      </span>
                    </div>
                    <p className="num mt-0.5 text-xs text-muted-foreground">
                      {c.occurrences} recorded · {c.open} of {c.entries} open
                      {c.drills > 0 &&
                        ` · across ${c.drills} drill${c.drills === 1 ? "" : "s"}`}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-rule pt-3">
                {analysis.byModule.map((m) => (
                  <span
                    key={m.module}
                    className={cn(
                      "num text-xs",
                      analysis.hotspotModule?.module === m.module &&
                        m.open > 0
                        ? "font-medium text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {MODULE_LABEL[m.module] ?? m.module}: {m.open} open /{" "}
                    {m.total} recorded
                  </span>
                ))}
              </div>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                Counts reflect the drills you have attempted — skills you
                practise more naturally record more errors. These are not
                band-score estimates.
              </p>
            </>
          )}

          {analysis.repeated.length > 0 && (
            <>
              <PanelTitle className="mt-5">Most repeated</PanelTitle>
              <div className="mt-2 flex flex-col">
                {analysis.repeated.map((e) => (
                  <Link
                    key={e.id}
                    href={drillHref(e.kind, e.refId, e.module)}
                    className="group flex items-center justify-between gap-3 border-b border-rule py-2.5 last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm text-foreground">
                        {e.title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {MODULE_LABEL[e.module] ?? e.module} · last{" "}
                        {relDay(e.lastSeenAt)}
                      </p>
                    </div>
                    <span className="num flex shrink-0 items-center gap-1 text-xs font-medium text-[#92400e]">
                      ×{e.occurrences}
                      <ArrowRight
                        size={11}
                        className="text-muted-foreground transition-transform group-hover:translate-x-0.5"
                      />
                    </span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </Panel>

        {/* Error list */}
        <Panel className="lg:col-span-3">
          <PanelTitle>Your errors</PanelTitle>
          <div className="mt-3">
            <NotebookBrowser entries={vms} />
          </div>
        </Panel>
      </div>
    </div>
  );
}
