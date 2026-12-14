"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  FolderOpen,
  FolderPlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowCard } from "@/components/panel";
import { cn } from "@/lib/utils";

export interface VocabFolderVM {
  id: number;
  name: string;
  topic: string | null;
  count: number;
}

export interface VocabWordVM {
  id: number;
  word: string;
  meaning: string | null;
  example: string | null;
  note: string | null;
  synonyms: string[];
  folderId: number | null;
  folderName: string | null;
  sourceLabel: string | null;
  href: string | null;
  reviews: number;
  lastResult: number | null;
  lastSeen: string | null;
  addedAt: string;
}

const RESULT_LABEL: Record<number, string> = {
  1: "Again",
  2: "Getting there",
  3: "Know it",
};

const RESULT_STYLE: Record<number, string> = {
  1: "bg-warning-soft text-[#92400e]",
  2: "bg-teal-soft text-teal",
  3: "bg-positive-soft text-[#04250e]",
};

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

const inputCls =
  "h-[34px] w-full rounded-lg border border-input bg-sheet px-3 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring";

type Sort = "newest" | "az" | "weakest";

export function VocabularyBrowser({
  folders,
  words,
}: {
  folders: VocabFolderVM[];
  words: VocabWordVM[];
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState("all");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [openId, setOpenId] = useState<number | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [showAddWord, setShowAddWord] = useState(false);
  const [showAddFolder, setShowAddFolder] = useState(false);
  const [wordForm, setWordForm] = useState({
    word: "",
    meaning: "",
    example: "",
    note: "",
    synonyms: "",
    folderId: "",
  });
  const [folderForm, setFolderForm] = useState({ name: "", topic: "" });
  const [editForm, setEditForm] = useState<{
    meaning: string;
    example: string;
    note: string;
    synonyms: string;
  } | null>(null);

  async function call(
    path: string,
    method: string,
    body?: unknown,
  ): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(data?.error ?? `Request failed (${res.status})`);
        return false;
      }
      return true;
    } catch {
      setError("Request failed — check your connection.");
      return false;
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  async function addWord(e: React.FormEvent) {
    e.preventDefault();
    if (!wordForm.word.trim()) return;
    const ok = await call("/api/vocab/words", "POST", {
      word: wordForm.word,
      meaning: wordForm.meaning || undefined,
      example: wordForm.example || undefined,
      note: wordForm.note || undefined,
      synonyms: wordForm.synonyms
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      folderId: wordForm.folderId ? Number(wordForm.folderId) : undefined,
    });
    if (ok) {
      setWordForm({
        word: "",
        meaning: "",
        example: "",
        note: "",
        synonyms: "",
        folderId: wordForm.folderId,
      });
    }
  }

  async function addFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!folderForm.name.trim()) return;
    const ok = await call("/api/vocab/folders", "POST", {
      name: folderForm.name,
      topic: folderForm.topic || undefined,
    });
    if (ok) setFolderForm({ name: "", topic: "" });
  }

  async function moveWord(w: VocabWordVM, folderId: string) {
    await call(`/api/vocab/words/${w.id}`, "PATCH", {
      folderId: folderId ? Number(folderId) : null,
    });
  }

  async function deleteWord(w: VocabWordVM) {
    if (confirmDeleteId !== w.id) {
      setConfirmDeleteId(w.id);
      return;
    }
    setConfirmDeleteId(null);
    await call(`/api/vocab/words/${w.id}`, "DELETE");
  }

  async function deleteFolder(f: VocabFolderVM) {
    await call(`/api/vocab/folders/${f.id}`, "DELETE");
  }

  async function renameFolder(
    f: VocabFolderVM,
    name: string,
    topic: string,
  ): Promise<boolean> {
    return call(`/api/vocab/folders/${f.id}`, "PATCH", {
      name: name || f.name,
      topic: topic || null,
    });
  }

  async function saveEdit(w: VocabWordVM) {
    if (!editForm) return;
    const ok = await call(`/api/vocab/words/${w.id}`, "PATCH", {
      meaning: editForm.meaning || null,
      example: editForm.example || null,
      note: editForm.note || null,
      synonyms: editForm.synonyms
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });
    if (ok) {
      setEditId(null);
      setEditForm(null);
    }
  }

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = words.filter((w) => {
      if (folder === "unfiled" && w.folderId != null) return false;
      if (folder !== "all" && folder !== "unfiled" && w.folderId !== Number(folder))
        return false;
      if (status === "never" && w.reviews > 0) return false;
      if (status !== "all" && status !== "never" && w.lastResult !== Number(status))
        return false;
      if (
        needle &&
        !`${w.word} ${w.meaning ?? ""} ${w.example ?? ""} ${w.note ?? ""} ${w.synonyms.join(" ")}`
          .toLowerCase()
          .includes(needle)
      )
        return false;
      return true;
    });
    if (sort === "az") {
      list.sort((a, b) => a.word.localeCompare(b.word));
    } else if (sort === "weakest") {
      list.sort(
        (a, b) =>
          (a.lastResult ?? 0) - (b.lastResult ?? 0) || b.reviews - a.reviews,
      );
    }
    return list;
  }, [words, q, folder, status, sort]);

  const folderFilter = (
    <Select value={folder} onChange={setFolder} label="Folder">
      <option value="all">All folders</option>
      <option value="unfiled">Unfiled</option>
      {folders.map((f) => (
        <option key={f.id} value={String(f.id)}>
          {f.name} ({f.count})
        </option>
      ))}
    </Select>
  );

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
            placeholder="Search words…"
            className={cn(inputCls, "pl-8")}
          />
        </label>
        {folderFilter}
        <Select value={status} onChange={setStatus} label="Status">
          <option value="all">Any status</option>
          <option value="never">Never reviewed</option>
          <option value="1">Again</option>
          <option value="2">Getting there</option>
          <option value="3">Know it</option>
        </Select>
        <Select value={sort} onChange={(v) => setSort(v as Sort)} label="Sort">
          <option value="newest">Newest</option>
          <option value="az">A–Z</option>
          <option value="weakest">Weakest</option>
        </Select>
        <div className="ml-auto flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setShowAddFolder((s) => !s);
              setShowAddWord(false);
            }}
          >
            <FolderPlus size={14} />
            New folder
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setShowAddWord((s) => !s);
              setShowAddFolder(false);
            }}
          >
            <Plus size={14} />
            Add word
          </Button>
        </div>
      </div>

      {error && (
        <p className="mt-2 rounded-lg bg-negative-soft px-3 py-2 text-xs text-[#7a1d14]">
          {error}
        </p>
      )}

      {/* Add-word form */}
      {showAddWord && (
        <form
          onSubmit={addWord}
          className="mt-3 rounded-lg border border-input bg-sheet p-3"
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              value={wordForm.word}
              onChange={(e) =>
                setWordForm((f) => ({ ...f, word: e.target.value }))
              }
              placeholder="Word or phrase *"
              className={inputCls}
              autoFocus
            />
            <input
              value={wordForm.meaning}
              onChange={(e) =>
                setWordForm((f) => ({ ...f, meaning: e.target.value }))
              }
              placeholder="Meaning"
              className={inputCls}
            />
            <input
              value={wordForm.example}
              onChange={(e) =>
                setWordForm((f) => ({ ...f, example: e.target.value }))
              }
              placeholder="Example sentence"
              className={inputCls}
            />
            <input
              value={wordForm.synonyms}
              onChange={(e) =>
                setWordForm((f) => ({ ...f, synonyms: e.target.value }))
              }
              placeholder="Related words, comma-separated"
              className={inputCls}
            />
            <input
              value={wordForm.note}
              onChange={(e) =>
                setWordForm((f) => ({ ...f, note: e.target.value }))
              }
              placeholder="Personal note"
              className={inputCls}
            />
            <select
              value={wordForm.folderId}
              onChange={(e) =>
                setWordForm((f) => ({ ...f, folderId: e.target.value }))
              }
              className={cn(inputCls, "appearance-none")}
            >
              <option value="">No folder</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          <div className="mt-2.5 flex gap-2">
            <Button type="submit" size="sm" disabled={!wordForm.word.trim() || busy}>
              Save word
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowAddWord(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {/* New-folder form */}
      {showAddFolder && (
        <form
          onSubmit={addFolder}
          className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-input bg-sheet p-3"
        >
          <input
            value={folderForm.name}
            onChange={(e) =>
              setFolderForm((f) => ({ ...f, name: e.target.value }))
            }
            placeholder="Folder name *"
            className={cn(inputCls, "w-44")}
            autoFocus
          />
          <input
            value={folderForm.topic}
            onChange={(e) =>
              setFolderForm((f) => ({ ...f, topic: e.target.value }))
            }
            placeholder="Topic, e.g. Environment"
            className={cn(inputCls, "flex-1 min-w-[180px]")}
          />
          <Button type="submit" size="sm" disabled={!folderForm.name.trim() || busy}>
            Create
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowAddFolder(false)}
          >
            Cancel
          </Button>
        </form>
      )}

      {/* Folders */}
      {folders.length > 0 && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {folders.map((f) => (
            <FolderCard
              key={f.id}
              folder={f}
              busy={busy}
              onDelete={() => deleteFolder(f)}
              onRename={(name, topic) => renameFolder(f, name, topic)}
            />
          ))}
        </div>
      )}

      {/* Word list */}
      {filtered.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-input px-4 py-3 text-[13px] text-muted-foreground">
          {words.length === 0
            ? "No words yet. Add one above, or save words from drill results."
            : "No words match these filters."}
        </p>
      ) : (
        <div className="mt-3 flex flex-col">
          {filtered.map((w) => {
            const expanded = openId === w.id;
            const editing = editId === w.id;
            return (
              <div key={w.id} className="border-b border-rule last:border-0">
                <button
                  onClick={() => {
                    setOpenId(expanded ? null : w.id);
                    setEditId(null);
                    setConfirmDeleteId(null);
                  }}
                  className="flex w-full items-center gap-3 py-3 text-left"
                >
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
                      w.lastResult
                        ? RESULT_STYLE[w.lastResult]
                        : "bg-sheet text-muted-foreground",
                    )}
                  >
                    {w.lastResult ? RESULT_LABEL[w.lastResult] : "New"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {w.word}
                      {w.synonyms.length > 0 && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          ≈ {w.synonyms.slice(0, 3).join(", ")}
                          {w.synonyms.length > 3 && "…"}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {w.folderName ?? "Unfiled"}
                      {w.meaning && ` · ${w.meaning}`}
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
                    {editing && editForm ? (
                      <div className="flex flex-col gap-2">
                        <input
                          value={editForm.meaning}
                          onChange={(e) =>
                            setEditForm((f) => f && { ...f, meaning: e.target.value })
                          }
                          placeholder="Meaning"
                          className={inputCls}
                        />
                        <input
                          value={editForm.example}
                          onChange={(e) =>
                            setEditForm((f) => f && { ...f, example: e.target.value })
                          }
                          placeholder="Example sentence"
                          className={inputCls}
                        />
                        <input
                          value={editForm.synonyms}
                          onChange={(e) =>
                            setEditForm((f) => f && { ...f, synonyms: e.target.value })
                          }
                          placeholder="Related words, comma-separated"
                          className={inputCls}
                        />
                        <input
                          value={editForm.note}
                          onChange={(e) =>
                            setEditForm((f) => f && { ...f, note: e.target.value })
                          }
                          placeholder="Personal note"
                          className={inputCls}
                        />
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => saveEdit(w)} disabled={busy}>
                            <Check size={13} />
                            Save
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditId(null);
                              setEditForm(null);
                            }}
                          >
                            <X size={13} />
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {w.meaning && (
                          <p className="rounded-lg bg-sheet border border-border px-3 py-2 text-[13px] leading-5 text-foreground">
                            {w.meaning}
                          </p>
                        )}
                        {w.example && (
                          <p className="mt-2 text-[13px] italic leading-5 text-muted-foreground">
                            “{w.example}”
                          </p>
                        )}
                        {w.synonyms.length > 0 && (
                          <p className="num mt-2 text-xs text-muted-foreground">
                            Related: {w.synonyms.join(" · ")}
                          </p>
                        )}
                        {w.note && (
                          <p className="mt-2 whitespace-pre-line text-[13px] leading-5 text-muted-foreground">
                            {w.note}
                          </p>
                        )}
                        <p className="num mt-2 text-xs text-muted-foreground">
                          Added {relDay(w.addedAt)}
                          {w.reviews > 0
                            ? ` · reviewed ${w.reviews}×${w.lastSeen ? `, last ${relDay(w.lastSeen)}` : ""}`
                            : " · not reviewed yet"}
                          {w.sourceLabel &&
                            ` · from ${w.sourceLabel}`}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {w.href && (
                            <Link
                              href={w.href}
                              className="flex items-center gap-1 rounded-full border border-input px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-muted-foreground/40"
                            >
                              Practise source
                              <ArrowRight size={11} />
                            </Link>
                          )}
                          <button
                            onClick={() => {
                              setEditId(w.id);
                              setEditForm({
                                meaning: w.meaning ?? "",
                                example: w.example ?? "",
                                note: w.note ?? "",
                                synonyms: w.synonyms.join(", "),
                              });
                            }}
                            className="flex items-center gap-1 rounded-full border border-input px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                          >
                            <Pencil size={11} />
                            Edit
                          </button>
                          <Select
                            value={w.folderId != null ? String(w.folderId) : ""}
                            onChange={(v) => moveWord(w, v)}
                            label="Move to folder"
                          >
                            <option value="">Unfiled</option>
                            {folders.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </Select>
                          <button
                            onClick={() => deleteWord(w)}
                            disabled={busy}
                            className={cn(
                              "flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50",
                              confirmDeleteId === w.id
                                ? "border-[#f0b4ae] bg-negative-soft/60 text-[#7a1d14]"
                                : "border-input text-muted-foreground hover:text-negative",
                            )}
                          >
                            <Trash2 size={11} />
                            {confirmDeleteId === w.id
                              ? "Click again to delete"
                              : "Delete"}
                          </button>
                        </div>
                      </>
                    )}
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

function FolderCard({
  folder,
  busy,
  onDelete,
  onRename,
}: {
  folder: VocabFolderVM;
  busy: boolean;
  onDelete: () => void;
  onRename: (name: string, topic: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [name, setName] = useState(folder.name);
  const [topic, setTopic] = useState(folder.topic ?? "");

  return (
    <RowCard className="flex-col items-stretch gap-2 py-3">
      {editing ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onRename(name, topic)) setEditing(false);
          }}
          className="flex flex-col gap-2"
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Folder name"
            className={inputCls}
            autoFocus
          />
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic"
            className={inputCls}
          />
          <div className="flex gap-2">
            <Button type="submit" size="xs" disabled={!name.trim() || busy}>
              Save
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <FolderOpen size={15} className="shrink-0 text-muted-foreground" />
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
              {folder.name}
            </p>
            <span className="num shrink-0 text-xs text-muted-foreground">
              {folder.count} {folder.count === 1 ? "word" : "words"}
            </span>
          </div>
          {folder.topic && (
            <p className="truncate text-xs text-muted-foreground">{folder.topic}</p>
          )}
          <div className="flex items-center gap-1.5">
            <Link
              href={`/vocabulary/review?folder=${folder.id}`}
              className="flex items-center gap-1 rounded-full border border-input px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-muted-foreground/40"
            >
              Review
              <ArrowRight size={10} />
            </Link>
            <button
              onClick={() => {
                setName(folder.name);
                setTopic(folder.topic ?? "");
                setEditing(true);
              }}
              className="flex items-center gap-1 rounded-full border border-input px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <Pencil size={10} />
              Edit
            </button>
            <button
              onClick={() => {
                if (confirming) onDelete();
                else setConfirming(true);
              }}
              disabled={busy}
              title={
                confirming
                  ? "Click again — words are unfiled, not deleted"
                  : "Delete folder"
              }
              className={cn(
                "flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50",
                confirming
                  ? "border-[#f0b4ae] bg-negative-soft/60 text-[#7a1d14]"
                  : "border-input text-muted-foreground hover:text-negative",
              )}
            >
              <Trash2 size={10} />
              {confirming && "Sure?"}
            </button>
          </div>
        </>
      )}
    </RowCard>
  );
}
