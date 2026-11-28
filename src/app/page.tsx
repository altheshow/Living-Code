import Cabinet from "@/components/Cabinet";
import { isSupabaseConfigured } from "@/lib/supabase";

export default function Home() {
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="mx-auto w-full max-w-3xl px-4 pt-10 pb-2 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-300/80">
          Living Code
        </p>
        <h1 className="mt-2 font-serif text-4xl">Your personal filing cabinet.</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-400">
          Four drawers — A the Plan, U Research, G Guardian &amp; Build, C
          Company &amp; Money. Call a folder by its call-out and jump straight
          to it. Your assistant can be given a key to help file — except one
          drawer, which no key opens.
        </p>
        {!isSupabaseConfigured && (
          <p className="mx-auto mt-3 inline-block rounded-full border border-zinc-700 px-3 py-1 text-[11px] text-zinc-400">
            Founder template — demo data
          </p>
        )}
      </header>
      <Cabinet />
      <footer className="pb-10 text-center text-xs text-zinc-600">
        Living Code — $1.99, once. No subscription. Your cabinet is yours.
        <span className="mt-2 block">
          <a className="underline" href="/privacy">
            Privacy
          </a>
          {" · "}
          <a className="underline" href="/support">
            Support
          </a>
        </span>
      </footer>
    </main>
  );
}
