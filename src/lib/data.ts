// Live data layer — the bridge between the Cabinet UI and Supabase.
// Row-level security does the guarding: every query below runs as the
// signed-in owner, and the policies in supabase/schema.sql only ever
// hand back that owner's rows. insight_entries are owner-only by policy
// AND by design — nothing outside the owner's own session reads them.

import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO_FOLDERS, type DrawerCode, type Folder } from "./demo-cabinet";

export interface InsightEntry {
  id: string;
  heading: string;
  body: string;
  writtenOn: string; // the WRITTEN stamp — set once by the DB, never updated
}

interface FolderRow {
  id: string;
  drawer: DrawerCode;
  callout: string;
  summary: string;
  body?: string | null;
  body_len?: number | null;
  filed_by: Folder["filedBy"];
  filed_by_label: string;
  created_at: string;
}

function rowToFolder(r: FolderRow): Folder {
  return {
    id: r.id,
    drawer: r.drawer,
    callout: r.callout,
    summary: r.summary,
    body: r.body || undefined,
    bodyLen: r.body_len ?? (r.body ? r.body.length : undefined),
    filedBy: r.filed_by,
    filedByLabel: r.filed_by_label || undefined,
    filedOn: r.created_at ? r.created_at.slice(0, 10) : undefined,
  };
}

// Load the signed-in owner's cabinet. On first sign-in there is no
// cabinet yet: create one and seed it with the founder template, so a
// new owner's cabinet starts as "mine as a demo template, make it yours."
// paidAt is the $1.99 stamp: a timestamp once the cabinet is unlocked,
// null while it is still a preview. If the column itself is missing
// (the money-block migration hasn't run yet), every existing cabinet
// predates the paywall — report it as grandfathered, never locked.
export async function loadOrSeedCabinet(
  sb: SupabaseClient,
  userId: string,
): Promise<{
  cabinetId: string;
  folders: Folder[];
  insights: InsightEntry[];
  paidAt: string | null;
}> {
  const { data: cabs, error } = await sb
    .from("cabinets")
    .select("*")
    .eq("owner_id", userId)
    .order("created_at")
    .limit(1);
  if (error) throw error;

  let cabinet = cabs?.[0];
  if (!cabinet) {
    const { data: created, error: cErr } = await sb
      .from("cabinets")
      .insert({ owner_id: userId, name: "My Cabinet", appearance: "midnight" })
      .select()
      .single();
    if (cErr) throw cErr;
    cabinet = created;

    const seed = DEMO_FOLDERS.map((f, i) => ({
      cabinet_id: cabinet.id,
      drawer: f.drawer,
      callout: f.callout,
      summary: f.summary,
      body: f.body ?? "",
      filed_by: "owner",
      filed_by_label: "",
      position: i,
    }));
    const { error: sErr } = await sb.from("folders").insert(seed);
    if (sErr) throw sErr;
  }

  // The list loads lengths, not pages (2026-11-28): body stays in the
  // database until the owner opens that one file, so a cabinet holding
  // whole books still opens lite. body_len is a generated column.
  const { data: folderRows, error: fErr } = await sb
    .from("folders")
    .select(
      "id, cabinet_id, drawer, callout, summary, filed_by, filed_by_label, position, created_at, updated_at, body_len",
    )
    .eq("cabinet_id", cabinet.id)
    .order("position")
    .order("created_at");
  if (fErr) throw fErr;

  const { data: insightRows, error: iErr } = await sb
    .from("insight_entries")
    .select("*")
    .eq("cabinet_id", cabinet.id)
    .order("created_at");
  if (iErr) throw iErr;

  const paidAt =
    "paid_at" in cabinet
      ? ((cabinet.paid_at as string | null) ?? null)
      : ((cabinet.created_at as string) ?? new Date(0).toISOString());

  return {
    cabinetId: cabinet.id as string,
    paidAt,
    folders: (folderRows as FolderRow[]).map(rowToFolder),
    insights: (insightRows ?? []).map((r) => ({
      id: r.id as string,
      heading: r.heading as string,
      body: r.body as string,
      writtenOn: r.written_on as string,
    })),
  };
}

// Fetch one folder's file page, on open only. The cabinet list never
// carries bodies; this is the single-folder read the reader calls.
export async function loadFolderBody(
  sb: SupabaseClient,
  folderId: string,
): Promise<string> {
  const { data, error } = await sb
    .from("folders")
    .select("body")
    .eq("id", folderId)
    .single();
  if (error) throw error;
  return (data?.body as string | null) ?? "";
}

// Remove one folder from the owner's cabinet — the owner's own hand
// only (the assistant door cannot delete). Returns true when a row was
// actually deleted, so the UI never pretends a removal happened.
export async function deleteFolder(
  sb: SupabaseClient,
  folderId: string,
): Promise<boolean> {
  const { data, error } = await sb
    .from("folders")
    .delete()
    .eq("id", folderId)
    .select("id");
  if (error) throw error;
  return (data ?? []).length > 0;
}

// Give an existing folder its file page (the card's "Add file" button).
// Owner-only, like every write here; the page lands whole, in one update.
export async function updateFolderBody(
  sb: SupabaseClient,
  folderId: string,
  body: string,
): Promise<void> {
  const { error } = await sb
    .from("folders")
    .update({ body })
    .eq("id", folderId);
  if (error) throw error;
}

// Store one of the owner's own photos or videos for a folder. The file
// lands in the private "folder-files" bucket under the owner's id; the
// folder's page keeps only a "FILE: <path>" line, and the reader swaps
// that line for a short-lived signed view of the file. Returns the path.
export async function uploadFolderFile(
  sb: SupabaseClient,
  userId: string,
  folderId: string,
  file: File,
): Promise<string> {
  const safeName = file.name.replace(/[^\w.\-]+/g, "_") || "file";
  const path = `${userId}/${folderId}/${Date.now()}-${safeName}`;
  const { error } = await sb.storage
    .from("folder-files")
    .upload(path, file, { contentType: file.type || undefined });
  if (error) throw error;
  return path;
}

export async function addFolder(
  sb: SupabaseClient,
  cabinetId: string,
  drawer: DrawerCode,
  callout: string,
  summary: string,
  body = "",
): Promise<Folder> {
  const { data, error } = await sb
    .from("folders")
    .insert({
      cabinet_id: cabinetId,
      drawer,
      callout,
      summary,
      body,
      filed_by: "owner",
      filed_by_label: "",
    })
    .select()
    .single();
  if (error) throw error;
  return rowToFolder(data as FolderRow);
}

export async function addInsight(
  sb: SupabaseClient,
  cabinetId: string,
  heading: string,
  body: string,
): Promise<InsightEntry> {
  const { data, error } = await sb
    .from("insight_entries")
    .insert({ cabinet_id: cabinetId, heading, body })
    .select()
    .single();
  if (error) throw error;
  return {
    id: data.id as string,
    heading: data.heading as string,
    body: data.body as string,
    writtenOn: data.written_on as string,
  };
}

// --- Assistant keys ---------------------------------------------------------
// The raw key is generated here, in the owner's browser, shown ONCE, and
// never stored anywhere — only its SHA-256 hash and a short display
// prefix go to the database. The assistant door (app/api/assistant)
// hashes whatever key it is handed and matches on the hash.

export type KeyLevel = "none" | "read" | "read_file";

export interface AssistantKey {
  id: string;
  name: string;
  keyPrefix: string;
  level: KeyLevel;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export async function listKeys(
  sb: SupabaseClient,
  cabinetId: string,
): Promise<AssistantKey[]> {
  const { data, error } = await sb
    .from("assistant_keys")
    .select("*")
    .eq("cabinet_id", cabinetId)
    .order("created_at");
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id as string,
    name: r.name as string,
    keyPrefix: r.key_prefix as string,
    level: r.level as KeyLevel,
    lastUsedAt: (r.last_used_at as string | null) ?? null,
    revokedAt: (r.revoked_at as string | null) ?? null,
    createdAt: r.created_at as string,
  }));
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Mint a key. Returns the raw key exactly once — the caller shows it to
// the owner and then lets it go.
export async function mintKey(
  sb: SupabaseClient,
  cabinetId: string,
  name: string,
  level: KeyLevel,
): Promise<{ rawKey: string; key: AssistantKey }> {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const rawKey = `lc_${token}`;
  const keyPrefix = `lc_${token.slice(0, 4)}`;
  const keyHash = await sha256Hex(rawKey);

  const { data, error } = await sb
    .from("assistant_keys")
    .insert({
      cabinet_id: cabinetId,
      name,
      key_prefix: keyPrefix,
      key_hash: keyHash,
      level,
    })
    .select()
    .single();
  if (error) throw error;
  return {
    rawKey,
    key: {
      id: data.id as string,
      name: data.name as string,
      keyPrefix: data.key_prefix as string,
      level: data.level as KeyLevel,
      lastUsedAt: null,
      revokedAt: null,
      createdAt: data.created_at as string,
    },
  };
}

// Revoking stamps revoked_at; the door checks it on every call, so the
// key dies on the very next knock.
export async function revokeKey(sb: SupabaseClient, id: string): Promise<void> {
  const { error } = await sb
    .from("assistant_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

// Editing an entry changes heading/body only — written_on is the WRITTEN
// stamp and is deliberately never part of an update.
export async function updateInsight(
  sb: SupabaseClient,
  id: string,
  heading: string,
  body: string,
): Promise<void> {
  const { error } = await sb
    .from("insight_entries")
    .update({ heading, body })
    .eq("id", id);
  if (error) throw error;
}

// --- Feature board ----------------------------------------------------------
// The app's public square (decided 2026-11-26): anyone signed in may
// suggest and vote; voting lives in yearly rounds. When a round closes,
// the founder answers the top idea in public — Built, or Passed WITH a
// note. A Pass without a note is refused here, in the data layer, so
// there is no silent graveyard. Founder powers are enforced by RLS
// (the founders table); these functions just carry the actions.

export interface BoardRound {
  id: string;
  year: number;
  status: "open" | "closed";
  roundNo: number; // chronological: 1, 2, 3… by creation order
}

export interface BoardSuggestion {
  id: string;
  roundId: string;
  authorLabel: string;
  title: string;
  benefit: string;
  outcome: "built" | "passed" | null;
  passNote: string | null;
  votes: number;
  mine: boolean; // the signed-in user has voted for this one
  createdAt: string;
}

export async function loadBoard(
  sb: SupabaseClient,
  userId: string,
): Promise<{
  round: BoardRound | null;
  suggestions: BoardSuggestion[];
  decided: BoardSuggestion[];
}> {
  const { data: roundRows, error: rErr } = await sb
    .from("feature_rounds")
    .select("*")
    .order("created_at");
  if (rErr) throw rErr;
  const rounds = (roundRows ?? []).map((r, i) => ({
    id: r.id as string,
    year: r.year as number,
    status: r.status as "open" | "closed",
    roundNo: i + 1,
  }));
  const round = rounds.length ? rounds[rounds.length - 1] : null;

  const { data: sugRows, error: sErr } = await sb
    .from("feature_suggestions")
    .select("*")
    .order("created_at");
  if (sErr) throw sErr;

  const ids = (sugRows ?? []).map((r) => r.id as string);
  const counts = new Map<string, number>();
  const mine = new Set<string>();
  if (ids.length) {
    const { data: voteRows, error: vErr } = await sb
      .from("feature_votes")
      .select("suggestion_id, voter_id")
      .in("suggestion_id", ids);
    if (vErr) throw vErr;
    for (const v of voteRows ?? []) {
      const sid = v.suggestion_id as string;
      counts.set(sid, (counts.get(sid) ?? 0) + 1);
      if (v.voter_id === userId) mine.add(sid);
    }
  }

  const all: BoardSuggestion[] = (sugRows ?? []).map((r) => ({
    id: r.id as string,
    roundId: r.round_id as string,
    authorLabel: (r.author_label as string) || "A member",
    title: r.title as string,
    benefit: (r.benefit as string) || "",
    outcome: (r.outcome as "built" | "passed" | null) ?? null,
    passNote: (r.pass_note as string | null) ?? null,
    votes: counts.get(r.id as string) ?? 0,
    mine: mine.has(r.id as string),
    createdAt: r.created_at as string,
  }));

  return {
    round,
    suggestions: round ? all.filter((s) => s.roundId === round.id) : [],
    decided: all
      .filter((s) => s.outcome !== null)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
  };
}

export async function addSuggestion(
  sb: SupabaseClient,
  roundId: string,
  authorLabel: string,
  title: string,
  benefit: string,
): Promise<void> {
  const { error } = await sb.from("feature_suggestions").insert({
    round_id: roundId,
    author_label: authorLabel,
    title,
    benefit,
  });
  if (error) throw error;
}

export async function toggleVote(
  sb: SupabaseClient,
  suggestionId: string,
  userId: string,
  hasVoted: boolean,
): Promise<void> {
  if (hasVoted) {
    const { error } = await sb
      .from("feature_votes")
      .delete()
      .eq("suggestion_id", suggestionId)
      .eq("voter_id", userId);
    if (error) throw error;
  } else {
    const { error } = await sb
      .from("feature_votes")
      .insert({ suggestion_id: suggestionId, voter_id: userId });
    if (error) throw error;
  }
}

// Founder only (RLS enforces): close the round — voting freezes.
export async function closeRound(
  sb: SupabaseClient,
  roundId: string,
): Promise<void> {
  const { error } = await sb
    .from("feature_rounds")
    .update({ status: "closed", closed_at: new Date().toISOString() })
    .eq("id", roundId);
  if (error) throw error;
}

// Founder only: open the next round.
export async function openNextRound(sb: SupabaseClient): Promise<void> {
  const { error } = await sb
    .from("feature_rounds")
    .insert({ year: new Date().getFullYear(), status: "open" });
  if (error) throw error;
}

// Founder only: the public verdict. A Pass REQUIRES its note — refused
// here without one, so no idea ever disappears quietly.
export async function setOutcome(
  sb: SupabaseClient,
  suggestionId: string,
  outcome: "built" | "passed",
  passNote: string,
): Promise<void> {
  if (outcome === "passed" && !passNote.trim()) {
    throw new Error("A pass needs its public note — no silent graveyard.");
  }
  const { error } = await sb
    .from("feature_suggestions")
    .update({
      outcome,
      pass_note: outcome === "passed" ? passNote.trim() : null,
    })
    .eq("id", suggestionId);
  if (error) throw error;
}
