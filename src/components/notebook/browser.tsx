"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleCheck,
  Search,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface NotebookEntryVM {
  id: number;
  category: string;
  categoryLabel: string;
  title: string;
  module: string;
  kindLabel: string;
  excerpt: string | null;
  note: string | null;
  occurrences: number;
  status: "open" | "reviewed" | "resolved";
  firstSeen: string; // ISO date
  lastSeen: string;
  reviewedAt: string | null;
  href: string;
}

const MODULE_LABEL: Record<string, string> = {
  writing: "Writing",
  reading: "Reading",
  listening: "Listening",
  speaking: "Speaking",
};

const STATUS_LABEL = {
  open: "Open",
  reviewed: "Reviewed",
  resolved: "Resolved",
} as const;

const STATUS_STYLE = {
  open: "bg-warning-soft text-[#92400e]",
  reviewed: "bg-teal-soft text-teal",
  resolved: "bg-positive-soft text-[#04250e]",
} as const;

function relDay(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - day.getTime()) / 86400000);
  if (diff === 0) return "today";
  if (diff === 1) return "yesterday";
  return `${diff} days ago`;
}

type Sort = "recent" | "frequent";

function Select({
  value,
  onChange,
  children,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  label: string;
}) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-[34px] appearance-none rounded-lg border border-input bg-sheet pl-3 pr-8 text-[13px] text-foreground outline-none transition-colors hover:border-muted-foreground/40 focus:border-ring"
      >
        {children}
      </select>
      <ChevronDown
        size={13}
        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
      />
    </label>
  );
}

export function NotebookBrowser({
  entries,
}: {
  entries: NotebookEntryVM[];
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [module, setModule] = useState("all");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState<Sort>("recent");
  const [openId, setOpenId] = useState<number | null>(null);
  const [pendingId, setPendingId] = useState<number | null>(null);

  const categories = useMemo(
    () => [...new Set(entries.map((e) => e.category))].sort(),
    [entries],
  );
  const modules = useMemo(
    () => [...new Set(entries.map((e) => e.module))].sort(),
    [entries],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = entries.filter((e) => {
      if (module !== "all" && e.module !== module) return false;
      if (category !== "all" && e.category !== category) return false;
      if (status !== "all" && e.status !== status) return false;
      if (
        needle &&
        !`${e.title} ${e.categoryLabel} ${e.excerpt ?? ""} ${e.note ?? ""}`
          .toLowerCase()
          .includes(needle)
      )
        return false;
      return true;
    });
    if (sort === "frequent") {
      list.sort(
        (a, b) =>
          b.occurrences - a.occurrences ||
          +new Date(b.lastSeen) - +new Date(a.lastSeen),
      );
    }
    return list;
  }, [entries, q, module, category, status, sort]);

  async function toggleReview(e: NotebookEntryVM) {
    const reviewed = e.status === "open"; // open → reviewed; reviewed → open
    setPendingId(e.id);
    try {
      await fetch(`/api/errors/${e.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewed }),
      });
    } finally {
      setPendingId(null);
      router.refresh();
    }
  }

  return (
    <div>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[180px] flex-1 sm:max-w-[280px]">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search errors…"
            className="h-[34px] w-full rounded-lg border border-input bg-sheet pl-8 pr-3 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring"
          />
        </label>
        <Select value={module} onChange={setModule} label="Skill">
          <option value="all">All skills</option>
          {modules.map((m) => (
            <option key={m} value={m}>
              {MODULE_LABEL[m] ?? m}
            </option>
          ))}
        </Select>
        <Select value={category} onChange={setCategory} label="Category">
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {entries.find((e) => e.category === c)?.categoryLabel ?? c}
            </option>
          ))}
        </Select>
        <Select value={status} onChange={setStatus} label="Status">
          <option value="all">Any status</option>
          <option value="open">Open</option>
          <option value="reviewed">Reviewed</option>
          <option value="resolved">Resolved</option>
        </Select>
        <Select
          value={sort}
          onChange={(v) => setSort(v as Sort)}
          label="Sort"
        >
          <option value="recent">Most recent</option>
          <option value="frequent">Most frequent</option>
        </Select>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-input px-4 py-3 text-[13px] text-muted-foreground">
          {entries.length === 0
            ? "Nothing logged yet. Do a few drills — mistakes you make will be grouped here with how often they happen."
            : "No errors match these filters."}
        </p>
      ) : (
        <div className="mt-3 flex flex-col">
          {filtered.map((e) => {
            const expanded = openId === e.id;
            return (
              <div key={e.id} className="border-b border-rule last:border-0">
                <button
                  onClick={() => setOpenId(expanded ? null : e.id)}
                  className="flex w-full items-center gap-3 py-3 text-left"
                >
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
                      STATUS_STYLE[e.status],
                    )}
                  >
                    {e.status === "resolved" && (
                      <CircleCheck size={11} className="mr-1 inline -mt-px" />
                    )}
                    {STATUS_LABEL[e.status]}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {e.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {MODULE_LABEL[e.module] ?? e.module} · {e.categoryLabel}
                      {" · "}
                      {e.occurrences === 1
                        ? "once"
                        : `×${e.occurrences}`}{" "}
                      · last {relDay(e.lastSeen)}
                    </p>
                  </div>
                  <ChevronDown
                    size={15}
                    className={cn(
                      "shrink-0 text-muted-foreground transition-transform",
                      expanded && "rotate-180",
                    )}
                  />
                </button>

                {expanded && (
                  <div className="pb-4 pl-1 pr-2">
                    {e.excerpt && (
                      <p className="rounded-lg bg-sheet border border-border px-3 py-2 text-[13px] leading-5 text-foreground">
                        {e.excerpt}
                      </p>
                    )}
                    {e.note && (
                      <p className="mt-2 whitespace-pre-line text-[13px] leading-5 text-muted-foreground">
                        {e.note}
                      </p>
                    )}
                    <p className="num mt-2 text-xs text-muted-foreground">
                      {e.kindLabel} · first seen {relDay(e.firstSeen)} ·{" "}
                      {e.occurrences} occurrence
                      {e.occurrences === 1 ? "" : "s"}
                      {e.reviewedAt && ` · reviewed ${relDay(e.reviewedAt)}`}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Link
                        href={e.href}
                        className="flex items-center gap-1 rounded-full border border-input px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-muted-foreground/40"
                      >
                        Practise this
                        <ArrowRight size={11} />
                      </Link>
                      {e.status !== "resolved" && (
                        <button
                          onClick={() => toggleReview(e)}
                          disabled={pendingId === e.id}
                          className="flex items-center gap-1 rounded-full border border-input px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                        >
                          {e.status === "open" ? (
                            <>
                              <Check size={11} />
                              Mark as reviewed
                            </>
                          ) : (
                            <>
                              <Undo2 size={11} />
                              Reopen
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
