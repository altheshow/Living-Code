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
    filedBy: r.filed_by,
    filedByLabel: r.filed_by_label || undefined,
    filedOn: r.created_at ? r.created_at.slice(0, 10) : undefined,
  };
}

// Load the signed-in owner's cabinet. On first sign-in there is no
// cabinet yet: create one and seed it with the founder template, so a
// new owner's cabinet starts as "mine as a demo template, make it yours."
export async function loadOrSeedCabinet(
  sb: SupabaseClient,
  userId: string,
): Promise<{ cabinetId: string; folders: Folder[]; insights: InsightEntry[] }> {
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
      filed_by: "owner",
      filed_by_label: "",
      position: i,
    }));
    const { error: sErr } = await sb.from("folders").insert(seed);
    if (sErr) throw sErr;
  }

  const { data: folderRows, error: fErr } = await sb
    .from("folders")
    .select("*")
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

  return {
    cabinetId: cabinet.id as string,
    folders: (folderRows as FolderRow[]).map(rowToFolder),
    insights: (insightRows ?? []).map((r) => ({
      id: r.id as string,
      heading: r.heading as string,
      body: r.body as string,
      writtenOn: r.written_on as string,
    })),
  };
}

export async function addFolder(
  sb: SupabaseClient,
  cabinetId: string,
  drawer: DrawerCode,
  callout: string,
  summary: string,
): Promise<Folder> {
  const { data, error } = await sb
    .from("folders")
    .insert({
      cabinet_id: cabinetId,
      drawer,
      callout,
      summary,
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
