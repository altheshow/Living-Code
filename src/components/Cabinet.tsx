"use client";

import { useMemo, useRef, useState } from "react";
import { DEMO_FOLDERS, DRAWERS, type Folder } from "@/lib/demo-cabinet";

interface InsightEntry {
  id: string;
  heading: string;
  body: string;
  writtenOn: string; // the WRITTEN stamp — set once, never changes
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function Cabinet() {
  const [query, setQuery] = useState("");
  const [jumpedId, setJumpedId] = useState<string | null>(null);
  const folderRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [entries, setEntries] = useState<InsightEntry[]>([]);
  const [heading, setHeading] = useState("");
  const [body, setBody] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const q = query.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!q) return DEMO_FOLDERS;
    return DEMO_FOLDERS.filter(
      (f) =>
        f.callout.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q),
    );
  }, [q]);

  function seek() {
    // A call-out typed in full is a jump: scroll to the folder, flash it,
    // and clear the filter (prototype v6 seek-merge behaviour).
    const target = DEMO_FOLDERS.find(
      (f) => f.callout.toLowerCase() === q,
    );
    if (target) {
      setQuery("");
      setJumpedId(target.id);
      requestAnimationFrame(() => {
        folderRefs.current[target.id]?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      });
      setTimeout(() => setJumpedId(null), 2400);
    }
  }

  function saveEntry() {
    if (!body.trim() && !heading.trim()) return;
    if (editingId) {
      setEntries((prev) =>
        prev.map((e) =>
          e.id === editingId ? { ...e, heading, body } : e,
        ),
      );
      setEditingId(null);
    } else {
      setEntries((prev) => [
        ...prev,
        { id: `e${Date.now()}`, heading, body, writtenOn: today() },
      ]);
    }
    setHeading("");
    setBody("");
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16">
      {/* Seek: one box — call-out jump + live find (v6 merge) */}
      <div className="sticky top-3 z-10 rounded-xl border border-amber-200/20 bg-zinc-900/95 p-3 shadow-lg backdrop-blur">
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && seek()}
            placeholder="Type a call-out to jump (e.g. G, Guardian Help) — or words to find"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
          />
          <button
            onClick={seek}
            className="shrink-0 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
          >
            Jump
          </button>
        </div>
        {q && (
          <p className="pt-2 text-xs text-zinc-400">
            {matches.length} matching folder{matches.length === 1 ? "" : "s"}
          </p>
        )}
      </div>

      {/* The four drawers */}
      {DRAWERS.map((drawer) => {
        const folders = matches.filter((f) => f.drawer === drawer.code);
        return (
          <section key={drawer.code} className="mt-8">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-md border border-amber-200/40 bg-zinc-800 font-serif text-lg text-amber-200">
                {drawer.code}
              </span>
              <h2 className="font-serif text-xl text-zinc-100">{drawer.name}</h2>
              <span className="text-xs text-zinc-500">
                {folders.length} folder{folders.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="mt-3 grid gap-3">
              {folders.map((folder) => (
                <FolderCard
                  key={folder.id}
                  folder={folder}
                  jumped={jumpedId === folder.id}
                  refCb={(el) => {
                    folderRefs.current[folder.id] = el;
                  }}
                />
              ))}
              {folders.length === 0 && (
                <p className="rounded-lg border border-dashed border-zinc-800 px-4 py-3 text-sm text-zinc-500">
                  Nothing in this drawer matches.
                </p>
              )}
            </div>
          </section>
        );
      })}

      {/* The locked drawer — Personal Insight. Owner-only, no exceptions:
          no assistant key and no guest share ever sees this block's data. */}
      <section className="mt-12 rounded-2xl border border-amber-200/30 bg-gradient-to-b from-zinc-800 to-zinc-900 p-5 shadow-xl">
        <div className="flex items-center gap-3">
          <span aria-hidden className="text-2xl">🔒</span>
          <div>
            <h2 className="font-serif text-xl text-amber-100">
              Personal Insight
            </h2>
            <p className="text-sm font-medium text-amber-200/90">
              No key opens this drawer.
            </p>
          </div>
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          Your assistant can read your whole cabinet — except this one. Not
          ours, not anyone&apos;s. This drawer is left out of key access
          entirely, with no exception switch.
        </p>

        <div className="mt-4 grid gap-3">
          {entries.map((entry) => (
            <article
              key={entry.id}
              className="rounded-lg bg-[#2a2135] p-4 text-zinc-100 ring-1 ring-purple-200/10"
            >
              {entry.heading && (
                <h3 className="font-serif text-base text-purple-100">
                  {entry.heading}
                </h3>
              )}
              <p className="whitespace-pre-wrap text-sm">{entry.body}</p>
              <div className="mt-2 flex items-center justify-between text-[11px] uppercase tracking-wide text-zinc-400">
                <span>Written {entry.writtenOn}</span>
                <button
                  onClick={() => {
                    setEditingId(entry.id);
                    setHeading(entry.heading);
                    setBody(entry.body);
                  }}
                  className="rounded border border-zinc-600 px-2 py-0.5 text-zinc-300 hover:border-amber-300/60"
                >
                  Edit
                </button>
              </div>
            </article>
          ))}
          {entries.length === 0 && (
            <p className="text-sm text-zinc-500">
              Empty — for now. What you write here stays here.
            </p>
          )}
        </div>

        <div className="mt-4 grid gap-2">
          <input
            value={heading}
            onChange={(e) => setHeading(e.target.value)}
            placeholder="Heading (optional)"
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write it by hand — it is stamped with the day written, and the stamp never changes."
            rows={3}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
          />
          <button
            onClick={saveEntry}
            className="justify-self-start rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
          >
            {editingId ? "Save changes" : "Write entry"}
          </button>
        </div>
      </section>
    </div>
  );
}

function FolderCard({
  folder,
  jumped,
  refCb,
}: {
  folder: Folder;
  jumped: boolean;
  refCb: (el: HTMLDivElement | null) => void;
}) {
  return (
    <div
      ref={refCb}
      className={`rounded-xl border bg-zinc-900 p-4 shadow transition ${
        jumped
          ? "border-amber-300 ring-2 ring-amber-300/60"
          : "border-zinc-800"
      }`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-serif text-base text-amber-100">{folder.callout}</h3>
        {folder.filedBy !== "owner" && (
          <span className="shrink-0 rounded-full border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-400">
            Filed by {folder.filedByLabel ?? folder.filedBy}
            {folder.filedOn ? ` · ${folder.filedOn}` : ""}
          </span>
        )}
      </div>
      <p className="mt-1 text-sm text-zinc-400">{folder.summary}</p>
    </div>
  );
}
