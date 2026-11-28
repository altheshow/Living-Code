// The assistant door.
//
// An AI assistant knocks here with a named key the cabinet's owner minted
// in the app. The key is hashed (SHA-256) and matched against
// assistant_keys; a revoked key fails on the very next knock. Levels:
//   read      — list the cabinet's folders
//   read_file — list, plus file new folders (stamped with the key's name)
// The door never reads or returns insight_entries: the owner's locked
// drawer is not behind this door, for any key, at any level.

import { createHash } from "node:crypto";
import { createServiceClient } from "@/lib/supabase-server";

const DENIED =
  "Access denied: that assistant key is not valid for this cabinet, or it has been revoked.";

interface DoorBody {
  key?: string;
  action?: string;
  drawer?: string;
  callout?: string;
  summary?: string;
  body?: string;
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

export async function POST(request: Request) {
  let body: DoorBody;
  try {
    body = (await request.json()) as DoorBody;
  } catch {
    return json({ error: "Request body must be JSON." }, 400);
  }

  const bearer = (request.headers.get("authorization") ?? "").trim();
  const presented =
    body.key ??
    request.headers.get("x-assistant-key") ??
    (bearer.toLowerCase().startsWith("bearer ")
      ? bearer.slice(7).trim()
      : "") ??
    "";
  if (!presented) {
    return json({ error: DENIED }, 401);
  }

  const keyHash = createHash("sha256").update(presented).digest("hex");

  let sb;
  try {
    sb = createServiceClient();
  } catch {
    return json({ error: "The assistant door is not configured." }, 500);
  }

  const { data: keyRow, error: keyErr } = await sb
    .from("assistant_keys")
    .select("*")
    .eq("key_hash", keyHash)
    .is("revoked_at", null)
    .maybeSingle();
  if (keyErr) {
    return json({ error: "The assistant door hit a problem." }, 500);
  }
  if (!keyRow) {
    return json({ error: DENIED }, 401);
  }
  if (keyRow.level === "none") {
    return json({ error: "Access denied: this key has no access." }, 403);
  }

  const action = body.action ?? "read";

  if (action === "read") {
    const { data: folders, error } = await sb
      .from("folders")
      .select("id, drawer, callout, summary, body, filed_by, filed_by_label, created_at")
      .eq("cabinet_id", keyRow.cabinet_id)
      .order("position")
      .order("created_at");
    if (error) {
      return json({ error: "Could not read the cabinet." }, 500);
    }
    await sb
      .from("assistant_keys")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", keyRow.id);
    return json({
      ok: true,
      key: { name: keyRow.name, level: keyRow.level },
      folders: (folders ?? []).map((f) => ({
        id: f.id,
        drawer: f.drawer,
        callout: f.callout,
        summary: f.summary,
        body: f.body || undefined,
        filedBy: f.filed_by,
        filedByLabel: f.filed_by_label || undefined,
        filedOn: f.created_at ? String(f.created_at).slice(0, 10) : undefined,
      })),
    });
  }

  if (action === "file") {
    if (keyRow.level !== "read_file") {
      return json({ error: "Access denied: this key is read-only." }, 403);
    }
    const drawer = body.drawer ?? "";
    const callout = (body.callout ?? "").trim();
    if (!["A", "U", "G", "C"].includes(drawer) || !callout) {
      return json(
        { error: "Filing needs a drawer (A, U, G or C) and a call-out." },
        400,
      );
    }
    const { data: created, error } = await sb
      .from("folders")
      .insert({
        cabinet_id: keyRow.cabinet_id,
        drawer,
        callout,
        summary: (body.summary ?? "").trim(),
        body: body.body ?? "",
        filed_by: "assistant",
        filed_by_label: keyRow.name,
      })
      .select()
      .single();
    if (error) {
      return json({ error: "Could not file that folder." }, 500);
    }
    await sb
      .from("assistant_keys")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", keyRow.id);
    return json({
      ok: true,
      filed: {
        id: created.id,
        drawer: created.drawer,
        callout: created.callout,
        filedByLabel: keyRow.name,
      },
    });
  }

  return json({ error: `Unknown action: ${action}` }, 400);
}
