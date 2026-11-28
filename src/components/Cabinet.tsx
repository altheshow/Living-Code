"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { DEMO_FOLDERS, DRAWERS, type DrawerCode, type Folder } from "@/lib/demo-cabinet";
import { createClient, isSupabaseConfigured } from "@/lib/supabase";
import {
  addFolder,
  addInsight,
  addSuggestion,
  closeRound,
  deleteFolder,
  listKeys,
  loadBoard,
  loadFolderBody,
  loadOrSeedCabinet,
  mintKey,
  openNextRound,
  revokeKey,
  setOutcome,
  toggleVote,
  updateFolderBody,
  updateInsight,
  uploadFolderFile,
  type AssistantKey,
  type BoardRound,
  type BoardSuggestion,
  type InsightEntry,
  type KeyLevel,
} from "@/lib/data";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function Cabinet() {
  const supabase = useMemo(() => (isSupabaseConfigured ? createClient() : null), []);

  // --- session + live data -------------------------------------------------
  const [user, setUser] = useState<User | null>(null);
  const [cabinetId, setCabinetId] = useState<string | null>(null);
  const [liveFolders, setLiveFolders] = useState<Folder[] | null>(null);
  const [liveStatus, setLiveStatus] = useState<string>("");

  // Auth form
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMode, setAuthMode] = useState<"in" | "up">("in");
  const [authMsg, setAuthMsg] = useState("");

  // Password recovery: `recovery` turns true when the owner arrives
  // through a reset email link, and stays true until they set a new
  // password. `passwordMsg` confirms the change in the signed-in bar.
  const [recovery, setRecovery] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [recoveryMsg, setRecoveryMsg] = useState("");
  const [passwordMsg, setPasswordMsg] = useState("");

  // --- seek ----------------------------------------------------------------
  const [query, setQuery] = useState("");
  const [jumpedId, setJumpedId] = useState<string | null>(null);
  const folderRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // --- insight entries -------------------------------------------------------
  const [entries, setEntries] = useState<InsightEntry[]>([]);
  const [heading, setHeading] = useState("");
  const [body, setBody] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  // --- add folder (signed-in owners) ----------------------------------------
  const [newDrawer, setNewDrawer] = useState<DrawerCode>("A");
  const [newCallout, setNewCallout] = useState("");
  const [newSummary, setNewSummary] = useState("");
  const [newBody, setNewBody] = useState("");
  const [folderMsg, setFolderMsg] = useState("");

  // --- money block: the $1.99 unlock -----------------------------------------
  const [paidAt, setPaidAt] = useState<string | null>(null);
  const [payMsg, setPayMsg] = useState("");
  const [payBusy, setPayBusy] = useState(false);

  // --- assistant keys (signed-in owners) -------------------------------------
  const [keys, setKeys] = useState<AssistantKey[]>([]);
  const [keyName, setKeyName] = useState("");
  const [keyLevel, setKeyLevel] = useState<KeyLevel>("read_file");
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [keysMsg, setKeysMsg] = useState("");

  // --- feature board (the public square) --------------------------------------
  const [boardRound, setBoardRound] = useState<BoardRound | null>(null);
  const [boardSuggestions, setBoardSuggestions] = useState<BoardSuggestion[]>([]);
  const [boardDecided, setBoardDecided] = useState<BoardSuggestion[]>([]);
  const [boardMsg, setBoardMsg] = useState("");
  const [sugName, setSugName] = useState("");
  const [sugTitle, setSugTitle] = useState("");
  const [sugBenefit, setSugBenefit] = useState("");
  const [passNotes, setPassNotes] = useState<Record<string, string>>({});
  const isFounder = user?.email === "allanschoffer@icloud.com";

  const folders = user && liveFolders ? liveFolders : DEMO_FOLDERS;

  // Pages load on open (2026-11-28): the list carries lengths only, so
  // the first open of a file fetches its page and folds it into state.
  async function ensureFolderBody(id: string) {
    if (!supabase || !liveFolders) return;
    const target = liveFolders.find((f) => f.id === id);
    if (!target || target.body) return;
    try {
      const body = await loadFolderBody(supabase, id);
      setLiveFolders((prev) =>
        prev
          ? prev.map((f) => (f.id === id ? { ...f, body: body || undefined } : f))
          : prev,
      );
    } catch {
      // leave the page unloaded — the card says so and a re-open retries
    }
  }

  // Remove a folder (Al's ask, 2026-11-28): owner-only, from the card.
  // The bookmark for that file goes with it.
  async function removeFolder(id: string) {
    if (!supabase || !liveFolders) return;
    try {
      const gone = await deleteFolder(supabase, id);
      if (!gone) return;
      try {
        window.localStorage.removeItem(`lc-page-${id}`);
      } catch {
        // no bookmark to clear — fine
      }
      setLiveFolders((prev) => (prev ? prev.filter((f) => f.id !== id) : prev));
    } catch {
      // leave the folder standing — a failed removal must not fake one
    }
  }

  // Add a file page to a folder that doesn't have one yet (Al's ask,
  // 2026-11-28): the write lands first, then the card gains its line,
  // its Open button, and its pages.
  async function addFileToFolder(id: string, body: string) {
    if (!supabase || !liveFolders) return;
    try {
      await updateFolderBody(supabase, id, body);
      setLiveFolders((prev) =>
        prev
          ? prev.map((f) =>
              f.id === id ? { ...f, body, bodyLen: body.length } : f,
            )
          : prev,
      );
    } catch {
      // leave the folder as it was — a failed filing must not fake one
    }
  }

  // Add one of the owner's own photos or videos to a folder (Al's ask,
  // 2026-11-28): the file goes to private storage, the page gains a
  // "FILE: <path>" line at its end, and the reader shows the picture or
  // plays the film from that line.
  async function addMediaToFolder(folderId: string, file: File) {
    if (!supabase || !user || !liveFolders) return;
    try {
      const path = await uploadFolderFile(supabase, user.id, folderId, file);
      const folder = liveFolders.find((f) => f.id === folderId);
      if (!folder) return;
      let body = folder.body;
      if (body === undefined) {
        body = (await loadFolderBody(supabase, folderId)) ?? "";
      }
      const line = `FILE: ${path}`;
      const next =
        body.trim().length > 0
          ? `${body.replace(/\s+$/, "")}\n\n${line}\n`
          : `${line}\n`;
      await updateFolderBody(supabase, folderId, next);
      setLiveFolders((prev) =>
        prev
          ? prev.map((f) =>
              f.id === folderId ? { ...f, body: next, bodyLen: next.length } : f,
            )
          : prev,
      );
    } catch {
      // leave the folder as it was — a failed upload must not fake one
    }
  }

  // Add one of the owner's own photos or videos to a Personal Insight
  // entry (Al's ask, 2026-11-28): same machinery as a folder page — the
  // file goes to private storage under the owner's id, the entry gains a
  // "FILE: <path>" line, and the reader plays it from that line. The
  // security does not move: insight_entries stay owner-only, and the
  // assistant door never queries them.
  async function addMediaToInsight(entryId: string, file: File) {
    if (!supabase || !user) return;
    try {
      const path = await uploadFolderFile(
        supabase,
        user.id,
        `insight-${entryId}`,
        file,
      );
      const entry = entries.find((e) => e.id === entryId);
      if (!entry) return;
      const line = `FILE: ${path}`;
      const next =
        entry.body.trim().length > 0
          ? `${entry.body.replace(/\s+$/, "")}\n\n${line}\n`
          : `${line}\n`;
      await updateInsight(supabase, entryId, entry.heading, next);
      setEntries((prev) =>
        prev.map((e) => (e.id === entryId ? { ...e, body: next } : e)),
      );
    } catch {
      // leave the entry as it was — a failed upload must not fake one
    }
  }

  // Load (or seed) the owner's cabinet whenever a session appears.
  const loadingFor = useRef<string | null>(null);
  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;

    async function load(u: User) {
      if (loadingFor.current === u.id) return;
      loadingFor.current = u.id;
      setLiveStatus("Loading your cabinet…");
      try {
        const data = await loadOrSeedCabinet(supabase!, u.id);
        if (cancelled) return;
        setCabinetId(data.cabinetId);
        setPaidAt(data.paidAt);
        setLiveFolders(data.folders);
        setEntries(data.insights);
        setLiveStatus("");
      } catch (e) {
        if (cancelled) return;
        loadingFor.current = null;
        setLiveStatus(
          `Could not load your cabinet: ${e instanceof Error ? e.message : "unknown error"}`,
        );
      }
    }

    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user ?? null;
      setUser(u);
      if (u) void load(u);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      const u = session?.user ?? null;
      setUser(u);
      if (u) {
        void load(u);
      } else {
        loadingFor.current = null;
        setCabinetId(null);
        setPaidAt(null);
        setLiveFolders(null);
        setEntries([]);
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [supabase]);

  async function handleAuth() {
    if (!supabase) return;
    setAuthMsg("");
    try {
      if (authMode === "in") {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword,
        });
        if (error) throw error;
        setAuthPassword("");
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
        });
        if (error) throw error;
        setAuthPassword("");
        if (!data.session) {
          setAuthMsg(
            "Account created — check your email for the confirmation link, then come back and sign in. (The link may land on a page that doesn't load; the confirmation still counts.)",
          );
          setAuthMode("in");
        }
      }
    } catch (e) {
      setAuthMsg(e instanceof Error ? e.message : "Something went wrong.");
    }
  }

  // Forgot password: email the owner a recovery link that lands back
  // here; the PASSWORD_RECOVERY event above then swaps the auth card
  // to the set-a-new-password panel.
  async function handleForgotPassword() {
    if (!supabase) return;
    const email = authEmail.trim();
    if (!email) {
      setAuthMsg("Type your email above first, then tap “Forgot password?”.");
      return;
    }
    setAuthMsg("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/`,
      });
      if (error) throw error;
      setAuthMsg(
        "Reset email sent — check your inbox and tap the link. It brings you back here to set a new password.",
      );
    } catch (e) {
      setAuthMsg(e instanceof Error ? e.message : "Could not send the reset email.");
    }
  }

  async function handleSetNewPassword() {
    if (!supabase) return;
    setRecoveryMsg("");
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword("");
      setRecovery(false);
      setPasswordMsg(
        "Password updated ✓ — this is the password that signs you in now. Save it when your browser offers.",
      );
    } catch (e) {
      setRecoveryMsg(e instanceof Error ? e.message : "Could not set the new password.");
    }
  }

  async function handleSignOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
  }

  // --- money block -----------------------------------------------------------
  // Start: ask the checkout route for a Stripe page and go there. The
  // payment itself happens on Stripe's page; nothing here touches a card.
  async function startCheckout() {
    if (!supabase || payBusy) return;
    setPayBusy(true);
    setPayMsg("");
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Sign in first.");
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const out = (await res.json()) as {
        url?: string;
        alreadyPaid?: boolean;
        paidAt?: string;
        error?: string;
      };
      if (out.alreadyPaid) {
        setPaidAt(out.paidAt ?? new Date().toISOString());
        setPayMsg("Your cabinet is already unlocked.");
        return;
      }
      if (!res.ok || !out.url) {
        throw new Error(out.error ?? "The checkout could not be opened.");
      }
      window.location.href = out.url;
    } catch (e) {
      setPayMsg(e instanceof Error ? e.message : "The checkout could not be opened.");
      setPayBusy(false);
    }
  }

  // Return: Stripe sends the owner back with ?checkout=success and a
  // session id. Verify it once, server-side, against Stripe's own
  // record — the stamp lands only if Stripe says "paid".
  const verifyRan = useRef(false);
  useEffect(() => {
    if (!supabase || !user || verifyRan.current) return;
    const params = new URLSearchParams(window.location.search);
    const mark = params.get("checkout");
    if (!mark) return;
    verifyRan.current = true;
    window.history.replaceState({}, "", window.location.pathname);
    if (mark === "cancelled") {
      setPayMsg("Checkout cancelled — nothing was charged.");
      return;
    }
    const sessionId = params.get("session_id");
    if (mark !== "success" || !sessionId) return;
    setPayMsg("Confirming your payment…");
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) throw new Error("Sign in to finish unlocking.");
        const res = await fetch("/api/checkout/verify", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ session_id: sessionId }),
        });
        const out = (await res.json()) as { paidAt?: string; error?: string };
        if (!res.ok || !out.paidAt) {
          throw new Error(out.error ?? "Payment could not be confirmed yet.");
        }
        setPaidAt(out.paidAt);
        setPayMsg("Payment confirmed — your cabinet is unlocked for good.");
      } catch (e) {
        setPayMsg(
          e instanceof Error ? e.message : "Payment could not be confirmed yet.",
        );
      }
    })();
  }, [supabase, user]);

  // Load the owner's keys once the cabinet is known.
  useEffect(() => {
    if (!supabase || !cabinetId) return;
    let cancelled = false;
    listKeys(supabase, cabinetId)
      .then((rows) => {
        if (!cancelled) setKeys(rows);
      })
      .catch(() => {
        if (!cancelled) setKeysMsg("Could not load your keys.");
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, cabinetId]);

  // Load the feature board once signed in (it is the public square —
  // readable by every signed-in member, founder or not).
  const refreshBoard = async () => {
    if (!supabase || !user) return;
    const b = await loadBoard(supabase, user.id);
    setBoardRound(b.round);
    setBoardSuggestions(b.suggestions);
    setBoardDecided(b.decided);
  };
  useEffect(() => {
    if (!supabase || !user || paidAt === null) return;
    let cancelled = false;
    loadBoard(supabase, user.id)
      .then((b) => {
        if (cancelled) return;
        setBoardRound(b.round);
        setBoardSuggestions(b.suggestions);
        setBoardDecided(b.decided);
      })
      .catch(() => {
        if (!cancelled) setBoardMsg("Could not load the feature board.");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, user, paidAt]);

  async function handleSuggest() {
    if (!supabase || !boardRound || !sugTitle.trim()) return;
    setBoardMsg("");
    try {
      await addSuggestion(
        supabase,
        boardRound.id,
        sugName.trim() || "A member",
        sugTitle.trim(),
        sugBenefit.trim(),
      );
      setSugTitle("");
      setSugBenefit("");
      await refreshBoard();
    } catch (e) {
      setBoardMsg(e instanceof Error ? e.message : "Could not post that suggestion.");
    }
  }

  async function handleVote(s: BoardSuggestion) {
    if (!supabase || !user || !boardRound || boardRound.status !== "open") return;
    setBoardMsg("");
    try {
      await toggleVote(supabase, s.id, user.id, s.mine);
      await refreshBoard();
    } catch (e) {
      setBoardMsg(e instanceof Error ? e.message : "That vote did not land.");
    }
  }

  async function handleCloseRound() {
    if (!supabase || !boardRound) return;
    setBoardMsg("");
    try {
      await closeRound(supabase, boardRound.id);
      await refreshBoard();
    } catch (e) {
      setBoardMsg(e instanceof Error ? e.message : "Could not close the round.");
    }
  }

  async function handleOpenRound() {
    if (!supabase) return;
    setBoardMsg("");
    try {
      await openNextRound(supabase);
      await refreshBoard();
    } catch (e) {
      setBoardMsg(e instanceof Error ? e.message : "Could not open the next round.");
    }
  }

  async function handleOutcome(s: BoardSuggestion, outcome: "built" | "passed") {
    if (!supabase) return;
    setBoardMsg("");
    try {
      await setOutcome(supabase, s.id, outcome, passNotes[s.id] ?? "");
      await refreshBoard();
    } catch (e) {
      setBoardMsg(e instanceof Error ? e.message : "That verdict did not land.");
    }
  }

  async function handleMint() {
    if (!supabase || !cabinetId || !keyName.trim()) return;
    setKeysMsg("");
    try {
      const { rawKey, key } = await mintKey(
        supabase,
        cabinetId,
        keyName.trim(),
        keyLevel,
      );
      setKeys((prev) => [...prev, key]);
      setFreshKey(rawKey);
      setKeyName("");
    } catch (e) {
      setKeysMsg(e instanceof Error ? e.message : "Could not mint that key.");
    }
  }

  async function handleRevoke(id: string) {
    if (!supabase) return;
    try {
      await revokeKey(supabase, id);
      setKeys((prev) =>
        prev.map((k) =>
          k.id === id ? { ...k, revokedAt: new Date().toISOString() } : k,
        ),
      );
    } catch (e) {
      setKeysMsg(e instanceof Error ? e.message : "Could not revoke that key.");
    }
  }

  // --- seek behaviour (v6 merge: exact call-out jumps, otherwise find) ------
  const q = query.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!q) return folders;
    return folders.filter(
      (f) =>
        f.callout.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q),
    );
  }, [q, folders]);

  function seek() {
    const target = folders.find((f) => f.callout.toLowerCase() === q);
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

  // --- insight save: DB when signed in, local when not -----------------------
  async function saveEntry() {
    if (!body.trim() && !heading.trim()) return;
    if (user && supabase && cabinetId) {
      try {
        if (editingId) {
          await updateInsight(supabase, editingId, heading, body);
          setEntries((prev) =>
            prev.map((e) => (e.id === editingId ? { ...e, heading, body } : e)),
          );
          setEditingId(null);
        } else {
          const created = await addInsight(supabase, cabinetId, heading, body);
          setEntries((prev) => [...prev, created]);
        }
        setHeading("");
        setBody("");
      } catch (e) {
        setLiveStatus(
          `Could not save that entry: ${e instanceof Error ? e.message : "unknown error"}`,
        );
      }
      return;
    }
    if (editingId) {
      setEntries((prev) =>
        prev.map((e) => (e.id === editingId ? { ...e, heading, body } : e)),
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

  async function saveFolder() {
    if (!supabase || !cabinetId || !newCallout.trim()) return;
    setFolderMsg("");
    try {
      const created = await addFolder(
        supabase,
        cabinetId,
        newDrawer,
        newCallout.trim(),
        newSummary.trim(),
        newBody,
      );
      setLiveFolders((prev) => (prev ? [...prev, created] : [created]));
      setNewCallout("");
      setNewSummary("");
      setNewBody("");
      setFolderMsg("Filed.");
    } catch (e) {
      setFolderMsg(e instanceof Error ? e.message : "Could not file that folder.");
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16">
      {/* Owner sign-in — live mode only. Signed out, the cabinet below is
          the founder template running on demo data. */}
      {isSupabaseConfigured && (
        <div className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
          {recovery ? (
            <div>
              <p className="text-sm font-medium text-zinc-200">Set a new password</p>
              <p className="mt-1 text-xs text-zinc-400">
                You came in through your reset link
                {user?.email ? (
                  <>
                    {" "}
                    for <span className="text-amber-200">{user.email}</span>
                  </>
                ) : (
                  ""
                )}
                . Choose the new password for your cabinet account.
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]">
                <input
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  type="password"
                  placeholder="New password"
                  autoComplete="new-password"
                  onKeyDown={(e) => e.key === "Enter" && handleSetNewPassword()}
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
                />
                <button
                  onClick={handleSetNewPassword}
                  className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
                >
                  Set new password
                </button>
              </div>
              {recoveryMsg && (
                <p className="mt-2 text-xs text-amber-100/90">{recoveryMsg}</p>
              )}
            </div>
          ) : user ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-zinc-300">
                Signed in as <span className="text-amber-200">{user.email}</span>
                {liveFolders ? (
                  <span className="text-zinc-400"> — this is your live cabinet. Changes save.</span>
                ) : (
                  <span className="text-zinc-400"> — loading…</span>
                )}
                {paidAt && (
                  <span className="text-emerald-300"> Cabinet unlocked ✓</span>
                )}
              </p>
              <button
                onClick={handleSignOut}
                className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:border-amber-300/60"
              >
                Sign out
              </button>
              {passwordMsg && (
                <p className="basis-full text-xs text-emerald-300">{passwordMsg}</p>
              )}
            </div>
          ) : (
            <div>
              <p className="text-sm font-medium text-zinc-200">
                {authMode === "in" ? "Sign in to your cabinet" : "Create your cabinet account"}
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <input
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  type="email"
                  placeholder="Email"
                  autoComplete="email"
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
                />
                <input
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  type="password"
                  placeholder="Password"
                  autoComplete={authMode === "in" ? "current-password" : "new-password"}
                  onKeyDown={(e) => e.key === "Enter" && handleAuth()}
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
                />
                <button
                  onClick={handleAuth}
                  className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
                >
                  {authMode === "in" ? "Sign in" : "Create account"}
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      setAuthMode(authMode === "in" ? "up" : "in");
                      setAuthMsg("");
                    }}
                    className="text-amber-200/80 underline-offset-2 hover:underline"
                  >
                    {authMode === "in"
                      ? "New here? Create an account"
                      : "Already have an account? Sign in"}
                  </button>
                  {authMode === "in" && (
                    <button
                      onClick={handleForgotPassword}
                      className="text-amber-200/80 underline-offset-2 hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </span>
                {liveStatus && <span className="text-zinc-400">{liveStatus}</span>}
              </div>
              {authMsg && <p className="mt-2 text-xs text-amber-100/90">{authMsg}</p>}
            </div>
          )}
          {user && liveStatus && (
            <p className="mt-2 text-xs text-amber-100/90">{liveStatus}</p>
          )}
        </div>
      )}

      {/* The money block — an unpaid owner's cabinet is a preview: they
          can look through it, and one $1.99 payment unlocks the write
          surfaces for good. A paid owner just sees the confirmation. */}
      {user && cabinetId && paidAt === null && (
        <section className="mb-6 rounded-xl border border-amber-200/30 bg-zinc-900 p-4">
          <h2 className="font-serif text-lg text-amber-100">
            Unlock your cabinet — $1.99, once
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            This is your cabinet in preview. One payment — no subscription,
            no renewal — opens filing, assistant keys, and your locked
            drawer, for good.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              onClick={startCheckout}
              disabled={payBusy}
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-60"
            >
              {payBusy ? "Opening checkout…" : "Unlock for $1.99"}
            </button>
            {payMsg && <span className="text-xs text-amber-100/90">{payMsg}</span>}
          </div>
        </section>
      )}
      {user && cabinetId && paidAt !== null && payMsg && (
        <p className="mb-6 rounded-xl border border-emerald-300/30 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-200">
          {payMsg}
        </p>
      )}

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
        const drawerFolders = matches.filter((f) => f.drawer === drawer.code);
        return (
          <section key={drawer.code} className="mt-8">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-md border border-amber-200/40 bg-zinc-800 font-serif text-lg text-amber-200">
                {drawer.code}
              </span>
              <h2 className="font-serif text-xl text-zinc-100">{drawer.name}</h2>
              <span className="text-xs text-zinc-500">
                {drawerFolders.length} folder{drawerFolders.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="mt-3 grid gap-3">
              {drawerFolders.map((folder) => (
                <FolderCard
                  key={folder.id}
                  folder={folder}
                  jumped={jumpedId === folder.id}
                  onOpen={ensureFolderBody}
                  onRemove={liveFolders ? removeFolder : undefined}
                  onAddFile={liveFolders ? addFileToFolder : undefined}
                  onAddMedia={liveFolders && user ? addMediaToFolder : undefined}
                  refCb={(el) => {
                    folderRefs.current[folder.id] = el;
                  }}
                />
              ))}
              {drawerFolders.length === 0 && (
                <p className="rounded-lg border border-dashed border-zinc-800 px-4 py-3 text-sm text-zinc-500">
                  Nothing in this drawer matches.
                </p>
              )}
            </div>
          </section>
        );
      })}

      {/* Add a folder — signed-in, unlocked owners file into their cabinet */}
      {user && cabinetId && paidAt !== null && (
        <section className="mt-10 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
          <h2 className="font-serif text-lg text-zinc-100">File a new folder</h2>
          <div className="mt-3 grid gap-2">
            <div className="flex gap-2">
              <select
                value={newDrawer}
                onChange={(e) => setNewDrawer(e.target.value as DrawerCode)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-300/60 focus:outline-none"
              >
                {DRAWERS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
              <input
                value={newCallout}
                onChange={(e) => setNewCallout(e.target.value)}
                placeholder="Call-out (e.g. G, Guardian Help)"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
              />
            </div>
            <textarea
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="What lives in this folder?"
              rows={2}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
            />
            <textarea
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder="File page (optional) — the full text inside this folder, opened with one tap"
              rows={4}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
            />
            <div className="flex items-center gap-3">
              <button
                onClick={saveFolder}
                className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
              >
                File it
              </button>
              {folderMsg && <span className="text-xs text-zinc-400">{folderMsg}</span>}
            </div>
          </div>
        </section>
      )}

      {/* Assistant keys — the owner mints named keys; the raw key shows
          ONCE here and is never stored. No key opens the locked drawer. */}
      {user && cabinetId && paidAt !== null && (
        <section className="mt-6 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
          <h2 className="font-serif text-lg text-zinc-100">Assistant keys</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Give your assistant a named key to read this cabinet — or to file
            into it. A key can be revoked any time, and it stops working on
            the very next knock. No key ever opens the locked drawer below.
          </p>

          <div className="mt-3 grid gap-2">
            {keys.map((k) => (
              <div
                key={k.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2"
              >
                <div className="text-sm">
                  <span className="text-zinc-100">{k.name}</span>{" "}
                  <span className="text-zinc-500">
                    · {k.keyPrefix}… ·{" "}
                    {k.level === "read_file"
                      ? "Read + File"
                      : k.level === "read"
                        ? "Read-only"
                        : "No access"}
                  </span>
                  <span className="block text-xs text-zinc-500">
                    {k.revokedAt
                      ? `Revoked ${k.revokedAt.slice(0, 10)}`
                      : k.lastUsedAt
                        ? `Last used ${k.lastUsedAt.slice(0, 10)}`
                        : "Never used"}
                  </span>
                </div>
                {!k.revokedAt && (
                  <button
                    onClick={() => handleRevoke(k.id)}
                    className="rounded border border-zinc-700 px-2 py-1 text-xs text-zinc-300 hover:border-red-400/60 hover:text-red-300"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
            {keys.length === 0 && (
              <p className="text-sm text-zinc-500">No keys yet.</p>
            )}
          </div>

          {freshKey && (
            <div className="mt-3 rounded-lg border border-amber-300/50 bg-amber-300/10 p-3">
              <p className="text-sm font-medium text-amber-100">
                Copy this key now — it will never be shown again.
              </p>
              <p className="mt-2 select-all break-all rounded bg-zinc-950 px-3 py-2 font-mono text-xs text-amber-200">
                {freshKey}
              </p>
              <button
                onClick={() => setFreshKey(null)}
                className="mt-2 rounded-lg bg-amber-400 px-3 py-1.5 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
              >
                I&apos;ve saved it
              </button>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <input
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="Key name (e.g. Bros tools)"
              className="min-w-44 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
            />
            <select
              value={keyLevel}
              onChange={(e) => setKeyLevel(e.target.value as KeyLevel)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-300/60 focus:outline-none"
            >
              <option value="read">Read-only</option>
              <option value="read_file">Read + File</option>
              <option value="none">No access</option>
            </select>
            <button
              onClick={handleMint}
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
            >
              Mint key
            </button>
          </div>
          {keysMsg && <p className="mt-2 text-xs text-amber-100/90">{keysMsg}</p>}
        </section>
      )}

      {/* Feature board — the public square. Suggestions are possibly
          included in a future update; we read everything, no promises.
          Yearly rounds; a close freezes voting; the top idea is answered
          in public — Built, or Passed with the reason posted. */}
      {user && paidAt !== null && (
        <section className="mt-6 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
          <h2 className="font-serif text-lg text-zinc-100">Feature board</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Suggest a feature — it may be included in a future update. We
            read everything; no promises. Voting runs in yearly rounds, and
            when a round closes, the top idea is answered in public: built,
            or passed with the reason posted. No silent graveyard.
          </p>

          {boardRound ? (
            <p className="mt-3 text-xs uppercase tracking-wide text-zinc-500">
              Round {boardRound.roundNo} · {boardRound.year} ·{" "}
              {boardRound.status === "open" ? "Open" : "Closed"}
            </p>
          ) : (
            <p className="mt-3 text-sm text-zinc-500">
              The first round opens soon.
            </p>
          )}

          <div className="mt-3 grid gap-2">
            {[...boardSuggestions]
              .sort((a, b) => b.votes - a.votes)
              .map((s) => (
                <div
                  key={s.id}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="text-sm">
                      <span className="text-zinc-100">{s.title}</span>{" "}
                      <span className="text-zinc-500">· {s.authorLabel}</span>
                      {s.benefit && (
                        <span className="block text-xs text-zinc-400">
                          {s.benefit}
                        </span>
                      )}
                      {s.outcome && (
                        <span className="mt-1 block text-xs">
                          <span
                            className={
                              s.outcome === "built"
                                ? "text-emerald-300"
                                : "text-amber-200"
                            }
                          >
                            {s.outcome === "built" ? "Built" : "Passed"}
                          </span>
                          {s.passNote && (
                            <span className="text-zinc-400">
                              {" "}
                              — {s.passNote}
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                    {boardRound?.status === "open" && !s.outcome && (
                      <button
                        onClick={() => handleVote(s)}
                        className={
                          s.mine
                            ? "rounded border border-amber-300/60 bg-amber-300/10 px-2 py-1 text-xs text-amber-200"
                            : "rounded border border-zinc-700 px-2 py-1 text-xs text-zinc-300 hover:border-amber-300/60 hover:text-amber-200"
                        }
                      >
                        {s.mine ? "Voted" : "Vote"} · {s.votes}
                      </button>
                    )}
                    {boardRound?.status !== "open" && !s.outcome && (
                      <span className="text-xs text-zinc-500">
                        {s.votes} vote{s.votes === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>
                  {isFounder &&
                    boardRound?.status === "closed" &&
                    !s.outcome && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <input
                          value={passNotes[s.id] ?? ""}
                          onChange={(e) =>
                            setPassNotes((prev) => ({
                              ...prev,
                              [s.id]: e.target.value,
                            }))
                          }
                          placeholder="Public note (required to pass)"
                          className="min-w-44 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
                        />
                        <button
                          onClick={() => handleOutcome(s, "built")}
                          className="rounded border border-emerald-400/50 px-2 py-1 text-xs text-emerald-300 hover:bg-emerald-400/10"
                        >
                          Mark built
                        </button>
                        <button
                          onClick={() => handleOutcome(s, "passed")}
                          className="rounded border border-amber-300/50 px-2 py-1 text-xs text-amber-200 hover:bg-amber-300/10"
                        >
                          Mark passed
                        </button>
                      </div>
                    )}
                </div>
              ))}
            {boardRound && boardSuggestions.length === 0 && (
              <p className="text-sm text-zinc-500">
                No suggestions yet this round — be the first.
              </p>
            )}
          </div>

          {boardRound?.status === "open" && (
            <div className="mt-3 grid gap-2">
              <input
                value={sugName}
                onChange={(e) => setSugName(e.target.value)}
                placeholder="Your name, shown on the board (optional)"
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
              />
              <input
                value={sugTitle}
                onChange={(e) => setSugTitle(e.target.value)}
                placeholder="What's the feature?"
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
              />
              <input
                value={sugBenefit}
                onChange={(e) => setSugBenefit(e.target.value)}
                placeholder="What would it do for you?"
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
              />
              <button
                onClick={handleSuggest}
                className="justify-self-start rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
              >
                Suggest a feature
              </button>
            </div>
          )}

          {isFounder && boardRound?.status === "open" && (
            <button
              onClick={handleCloseRound}
              className="mt-3 rounded border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:border-red-400/60 hover:text-red-300"
            >
              Close round {boardRound.roundNo} (founder)
            </button>
          )}
          {isFounder && boardRound?.status === "closed" && (
            <button
              onClick={handleOpenRound}
              className="mt-3 rounded border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:border-amber-300/60 hover:text-amber-200"
            >
              Open the next round (founder)
            </button>
          )}

          {boardDecided.length > 0 && (
            <div className="mt-4">
              <h3 className="text-sm font-medium text-zinc-200">
                Answered in public
              </h3>
              <div className="mt-2 grid gap-2">
                {boardDecided.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  >
                    <span className="text-zinc-100">{s.title}</span>{" "}
                    <span
                      className={
                        s.outcome === "built"
                          ? "text-emerald-300"
                          : "text-amber-200"
                      }
                    >
                      · {s.outcome === "built" ? "Built" : "Passed"}
                    </span>
                    {s.passNote && (
                      <span className="block text-xs text-zinc-400">
                        {s.passNote}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          {boardMsg && (
            <p className="mt-2 text-xs text-amber-100/90">{boardMsg}</p>
          )}
        </section>
      )}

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
            <InsightCard
              key={entry.id}
              entry={entry}
              onEdit={() => {
                setEditingId(entry.id);
                setHeading(entry.heading);
                setBody(entry.body);
              }}
              onAddMedia={
                user && cabinetId && paidAt !== null
                  ? addMediaToInsight
                  : undefined
              }
            />
          ))}
          {entries.length === 0 && (
            <p className="text-sm text-zinc-500">
              {user
                ? "Empty — for now. What you write here stays here, saved in your locked drawer."
                : "Empty — for now. What you write here stays here."}
            </p>
          )}
        </div>

        {user && cabinetId && paidAt === null ? (
          <p className="mt-4 text-sm text-zinc-400">
            The editor opens when your cabinet is unlocked — one $1.99
            payment, above. What you write here will stay here.
          </p>
        ) : (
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
              placeholder="Write, or paste a whole page — it is stamped with the day written, and the stamp never changes."
              rows={8}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
            />
            <button
              onClick={saveEntry}
              className="justify-self-start rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
            >
              {editingId ? "Save changes" : "Write entry"}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function FolderCard({
  folder,
  jumped,
  refCb,
  onOpen,
  onRemove,
  onAddFile,
  onAddMedia,
}: {
  folder: Folder;
  jumped: boolean;
  refCb: (el: HTMLDivElement | null) => void;
  onOpen?: (id: string) => void;
  onRemove?: (id: string) => void;
  onAddFile?: (id: string, body: string) => void;
  onAddMedia?: (id: string, file: File) => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  // The list knows the page's length before it holds the page itself.
  const pageLen = folder.body?.length ?? folder.bodyLen ?? 0;
  const hasPage = pageLen > 0;
  // Al's picture (2026-11-28): the folder stays small on the outside; a
  // dashed line under it shows the page inside, stretched to its size.
  // Scale: a full-width line is a million characters inside (square-root
  // scale, so a short page still shows a nub of line).
  const pagePct = hasPage
    ? Math.min(100, Math.max(6, (Math.sqrt(pageLen) / Math.sqrt(1_000_000)) * 100))
    : 0;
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
        <span className="flex shrink-0 items-center gap-2">
          {hasPage && (
            <span className="rounded-full border border-amber-200/40 px-2 py-0.5 text-[11px] text-amber-200/90">
              File page inside
            </span>
          )}
          {folder.filedBy !== "owner" && (
            <span className="rounded-full border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-400">
              Filed by {folder.filedByLabel ?? folder.filedBy}
              {folder.filedOn ? ` · ${folder.filedOn}` : ""}
            </span>
          )}
        </span>
      </div>
      <p className="mt-1 text-sm text-zinc-400">{folder.summary}</p>
      {hasPage && (
        <div className="mt-3" aria-hidden>
          <div
            className="border-t-2 border-dashed border-amber-200/50"
            style={{ width: `${pagePct}%` }}
          />
          <p className="mt-1 text-[11px] text-zinc-500">
            {pageLen.toLocaleString("en-CA")} characters inside
          </p>
        </div>
      )}
      {(hasPage || onRemove || (onAddFile && !hasPage) || onAddMedia) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {hasPage && (
            <button
              onClick={() => {
                if (!open) onOpen?.(folder.id);
                setOpen((v) => !v);
              }}
              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:border-amber-300/60"
            >
              {open ? "Close the file" : "Open the file →"}
            </button>
          )}
          {onRemove && !confirming && (
            <button
              onClick={() => setConfirming(true)}
              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:border-amber-300/60"
            >
              Remove file
            </button>
          )}
          {onRemove && confirming && (
            <>
              <span className="text-sm text-zinc-300">Remove for good?</span>
              <button
                onClick={() => onRemove(folder.id)}
                className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:border-amber-300/60"
              >
                Yes, remove it
              </button>
              <button
                onClick={() => setConfirming(false)}
                className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:border-amber-300/60"
              >
                Keep it
              </button>
            </>
          )}
          {onAddFile && !hasPage && !adding && (
            <button
              onClick={() => setAdding(true)}
              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:border-amber-300/60"
            >
              Add file
            </button>
          )}
          {onAddMedia && (
            <>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:border-amber-300/60"
              >
                Add photo or video
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onAddMedia(folder.id, f);
                  e.target.value = "";
                }}
              />
            </>
          )}
        </div>
      )}
      {adding && (
        <div className="mt-3">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={8}
            placeholder="Type or paste the page for this folder…"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm leading-relaxed text-zinc-100 focus:border-amber-300/60 focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                if (draft.trim().length === 0) return;
                onAddFile?.(folder.id, draft);
                setAdding(false);
                setDraft("");
              }}
              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:border-amber-300/60"
            >
              File it
            </button>
            <button
              onClick={() => {
                setAdding(false);
                setDraft("");
              }}
              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:border-amber-300/60"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {hasPage && open && folder.body && (
        <FilePage body={folder.body} folderId={folder.id} />
      )}
      {hasPage && open && !folder.body && (
        <p className="mt-3 rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-sm text-zinc-400">
          Loading the page…
        </p>
      )}
    </div>
  );
}

// A Personal Insight entry, given the same manners as a folder's file
// page (Al's ask, 2026-11-28): it stays small on the outside — heading,
// stamp, dashed page line — and opens into the same reader, with the
// same Add photo or video. The security is untouched: entries live in
// insight_entries, which the assistant door never queries and no key
// opens; only the owner's own session renders this card.
function InsightCard({
  entry,
  onEdit,
  onAddMedia,
}: {
  entry: InsightEntry;
  onEdit: () => void;
  onAddMedia?: (id: string, file: File) => void;
}) {
  const [open, setOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pageLen = entry.body?.length ?? 0;
  const hasPage = pageLen > 0;
  const pagePct = hasPage
    ? Math.min(100, Math.max(6, (Math.sqrt(pageLen) / Math.sqrt(1_000_000)) * 100))
    : 0;
  return (
    <article className="rounded-lg bg-[#2a2135] p-4 text-zinc-100 ring-1 ring-purple-200/10">
      <div className="flex items-baseline justify-between gap-3">
        {entry.heading ? (
          <h3 className="font-serif text-base text-purple-100">
            {entry.heading}
          </h3>
        ) : (
          <span />
        )}
        {hasPage && (
          <span className="shrink-0 rounded-full border border-purple-200/30 px-2 py-0.5 text-[11px] text-purple-200/80">
            File page inside
          </span>
        )}
      </div>
      {hasPage && (
        <div className="mt-3" aria-hidden>
          <div
            className="border-t-2 border-dashed border-purple-200/40"
            style={{ width: `${pagePct}%` }}
          />
          <p className="mt-1 text-[11px] text-zinc-500">
            {pageLen.toLocaleString("en-CA")} characters inside
          </p>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {hasPage && (
          <button
            onClick={() => setOpen((v) => !v)}
            className="rounded-lg border border-zinc-600 px-3 py-1.5 text-sm text-zinc-200 hover:border-amber-300/60"
          >
            {open ? "Close the file" : "Open the file →"}
          </button>
        )}
        <button
          onClick={onEdit}
          className="rounded-lg border border-zinc-600 px-3 py-1.5 text-sm text-zinc-200 hover:border-amber-300/60"
        >
          Edit
        </button>
        {onAddMedia && (
          <>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-zinc-600 px-3 py-1.5 text-sm text-zinc-200 hover:border-amber-300/60"
            >
              Add photo or video
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onAddMedia(entry.id, f);
                e.target.value = "";
              }}
            />
          </>
        )}
        <span className="ml-auto text-[11px] uppercase tracking-wide text-zinc-400">
          Written {entry.writtenOn}
        </span>
      </div>
      {hasPage && open && (
        <FilePage body={entry.body} folderId={`insight-${entry.id}`} />
      )}
    </article>
  );
}

// Al's numbered pages (2026-11-28): a long file page is cut into pages of
// about a paperback page each, flipped with tabs that carry just the
// number — no other info. Short pages show whole, with no tabs at all.
const PAGE_CHARS = 3000;

function splitPages(body: string): string[] {
  if (body.length <= PAGE_CHARS) return [body];
  const pages: string[] = [];
  let i = 0;
  while (i < body.length) {
    let end = Math.min(i + PAGE_CHARS, body.length);
    if (end < body.length) {
      const slice = body.slice(i, end);
      const nl = slice.lastIndexOf("\n");
      const sp = slice.lastIndexOf(" ");
      const cut =
        nl > PAGE_CHARS - 400 ? nl + 1 : sp > PAGE_CHARS - 400 ? sp + 1 : PAGE_CHARS;
      end = i + cut;
    }
    pages.push(body.slice(i, end));
    i = end;
  }
  return pages;
}

function FilePage({ body, folderId }: { body: string; folderId: string }) {
  const pages = useMemo(() => splitPages(body), [body]);
  // Al's bookmark (2026-11-28): the reader remembers the page he was on
  // and opens back up to it. Saved on every flip, kept on this device.
  const storeKey = `lc-page-${folderId}`;
  const [page, setPage] = useState(() => {
    try {
      const saved = Number(window.localStorage.getItem(storeKey));
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [dial, setDial] = useState("");
  useEffect(() => {
    try {
      window.localStorage.setItem(storeKey, String(page));
    } catch {
      // storage unavailable — the reader still works, it just won't remember
    }
  }, [page, storeKey]);
  if (pages.length <= 1) {
    return (
      <div className="mt-3 rounded-lg border border-zinc-800 bg-zinc-950 p-4">
        <PageText text={body} />
      </div>
    );
  }
  const current = Math.min(page, pages.length - 1);
  const start = Math.max(0, Math.min(current - 4, pages.length - 9));
  const windowNums: number[] = [];
  for (let n = start; n < Math.min(start + 9, pages.length); n++) windowNums.push(n);
  const tabCls = (active: boolean) =>
    `min-w-9 rounded-lg border px-2 py-1.5 text-sm ${
      active
        ? "border-amber-300 bg-amber-400 font-semibold text-zinc-950"
        : "border-zinc-700 text-zinc-200 hover:border-amber-300/60"
    }`;
  const arrowCls =
    "min-w-9 rounded-lg border border-zinc-700 px-2 py-1.5 text-sm text-zinc-200 hover:border-amber-300/60 disabled:opacity-30 disabled:hover:border-zinc-700";
  return (
    <div className="mt-3 rounded-lg border border-zinc-800 bg-zinc-950 p-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => setPage(Math.max(0, current - 1))}
          disabled={current === 0}
          className={arrowCls}
          aria-label="Previous page"
        >
          ‹
        </button>
        {windowNums.map((n) => (
          <button key={n} onClick={() => setPage(n)} className={tabCls(n === current)}>
            {n + 1}
          </button>
        ))}
        <button
          onClick={() => setPage(Math.min(pages.length - 1, current + 1))}
          disabled={current === pages.length - 1}
          className={arrowCls}
          aria-label="Next page"
        >
          ›
        </button>
      </div>
      <div className="mt-3 flex items-center gap-2 text-sm text-zinc-400">
        <span>Go to page</span>
        <input
          type="number"
          min={1}
          max={pages.length}
          value={dial}
          onChange={(e) => setDial(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              const n = parseInt(dial, 10);
              if (!Number.isNaN(n)) {
                setPage(Math.min(pages.length - 1, Math.max(0, n - 1)));
                setDial("");
              }
            }
          }}
          className="w-20 rounded-lg border-2 border-amber-300 bg-amber-400/10 px-2 py-1.5 text-center text-base font-semibold text-zinc-50 focus:outline-none"
        />
        <span>of {pages.length}</span>
        <button
          onClick={() => {
            const n = parseInt(dial, 10);
            if (!Number.isNaN(n)) {
              setPage(Math.min(pages.length - 1, Math.max(0, n - 1)));
              setDial("");
            }
          }}
          className="rounded-lg border border-amber-300 bg-amber-400 px-3 py-1.5 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
        >
          Go
        </button>
      </div>
      <div className="mt-4">
        <PageText text={pages[current]} />
      </div>
    </div>
  );
}

// Image pages (2026-11-28, Al's ask): a page is still text — but a line
// that is a picture's address on its own renders as the picture, right
// there in the page, and every other web address in the text becomes a
// tappable link instead of dead letters.
const IMAGE_LINE = /^https?:\/\/\S+\.(png|jpe?g|webp|gif|avif)(\?\S*)?$/i;
const VIDEO_LINE = /^https?:\/\/\S+\.(mp4|webm|mov|m4v)(\?\S*)?$/i;
const FILE_LINE = /^FILE:\s*(\S+)$/;
const URL_IN_TEXT = /(https?:\/\/[^\s]+)/g;

function linkify(text: string, keyBase: string) {
  return text.split(URL_IN_TEXT).map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={`${keyBase}-${i}`}
        href={part}
        target="_blank"
        rel="noreferrer"
        className="break-all text-amber-200 underline decoration-amber-200/50 underline-offset-2"
      >
        {part}
      </a>
    ) : (
      <span key={`${keyBase}-${i}`}>{part}</span>
    ),
  );
}

function PageText({ text }: { text: string }) {
  const blocks: (
    | string
    | { img: string }
    | { video: string }
    | { stored: string }
  )[] = [];
  let buf: string[] = [];
  const flush = () => {
    if (buf.length) {
      blocks.push(buf.join("\n"));
      buf = [];
    }
  };
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    const fileMatch = trimmed.match(FILE_LINE);
    if (fileMatch) {
      flush();
      blocks.push({ stored: fileMatch[1] });
    } else if (IMAGE_LINE.test(trimmed) || VIDEO_LINE.test(trimmed)) {
      flush();
      blocks.push(
        IMAGE_LINE.test(trimmed) ? { img: trimmed } : { video: trimmed },
      );
    } else {
      buf.push(line);
    }
  }
  flush();
  return (
    <div>
      {blocks.map((b, i) =>
        typeof b === "string" ? (
          <p
            key={i}
            className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200"
          >
            {linkify(b, `b${i}`)}
          </p>
        ) : "img" in b ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={b.img}
            alt=""
            loading="lazy"
            className="my-2 w-full rounded-lg border border-zinc-800"
          />
        ) : "video" in b ? (
          <video
            key={i}
            src={b.video}
            controls
            playsInline
            preload="metadata"
            className="my-2 w-full rounded-lg border border-zinc-800"
          />
        ) : (
          <StoredMedia key={i} path={b.stored} />
        ),
      )}
    </div>
  );
}

// One of the owner's own stored files: the page holds only its path, and
// the view is a short-lived signed address minted on the spot — the
// bucket itself stays private, and so does everything in it.
function StoredMedia({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const sb = createClient();
    let live = true;
    sb.storage
      .from("folder-files")
      .createSignedUrl(path, 3600)
      .then(({ data }) => {
        if (live && data?.signedUrl) setUrl(data.signedUrl);
      });
    return () => {
      live = false;
    };
  }, [path]);
  if (!url) {
    return <p className="my-2 text-sm text-zinc-500">Loading…</p>;
  }
  if (/\.(mp4|webm|mov|m4v)$/i.test(path)) {
    return (
      <video
        src={url}
        controls
        playsInline
        preload="metadata"
        className="my-2 w-full rounded-lg border border-zinc-800"
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      loading="lazy"
      className="my-2 w-full rounded-lg border border-zinc-800"
    />
  );
}
