export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="mx-auto w-full max-w-3xl px-4 pt-10 pb-2 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-300/80">
          Living Code
        </p>
        <h1 className="mt-2 font-serif text-4xl">Privacy Policy</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-400">
          Last updated: November 28, 2026
        </p>
      </header>

      <section className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 text-sm leading-6 text-zinc-300">
        <p>
          Living Code is a personal filing cabinet on the web. This page says,
          in plain language, what information the app holds and what happens
          to it.
        </p>

        <div>
          <h2 className="mb-1 font-serif text-xl text-zinc-100">What we hold</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>Your account email address, so you can sign in.</li>
            <li>
              The contents of your cabinet: your drawers, folders, and filing
              notes — the things you choose to file.
            </li>
            <li>
              Your Personal Insight entries. These are locked to you alone in
              the database itself. No assistant key can open that drawer, and
              there is no exception switch.
            </li>
            <li>
              If you create assistant keys: the key&apos;s name, the access
              level you chose (Read-only or Read + File), and a fingerprint of
              the key. The key itself is shown to you once and is never stored.
            </li>
            <li>
              If you unlock your cabinet: a record that you paid, confirmed
              with Stripe.
            </li>
          </ul>
        </div>

        <div>
          <h2 className="mb-1 font-serif text-xl text-zinc-100">Payments</h2>
          <p>
            Payments are processed by Stripe. Your card number goes to Stripe
            and never touches Living Code. Stripe&apos;s own privacy policy
            covers how Stripe handles payment information.
          </p>
        </div>

        <div>
          <h2 className="mb-1 font-serif text-xl text-zinc-100">What we never do</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>We never sell your information. Ever.</li>
            <li>
              We do not run ads in Living Code, and we do not track you across
              other websites.
            </li>
          </ul>
        </div>

        <div>
          <h2 className="mb-1 font-serif text-xl text-zinc-100">
            Who can see your cabinet
          </h2>
          <p>
            Only you, signed in — and, if you mint an assistant key, the
            assistant you gave that key to, at exactly the access level you
            chose, until you revoke it. Everything an assistant files is
            stamped with its key&apos;s name so you can see who put it there.
          </p>
        </div>

        <div>
          <h2 className="mb-1 font-serif text-xl text-zinc-100">Your choices</h2>
          <p>
            You can revoke an assistant key at any time. To ask about or
            export your data, email us at{" "}
            <a
              className="text-amber-300 underline"
              href="mailto:allanschoffer@icloud.com"
            >
              allanschoffer@icloud.com
            </a>
            . To delete your account and cabinet data, email us at the same
            address and we will delete it.
          </p>
        </div>

        <div>
          <h2 className="mb-1 font-serif text-xl text-zinc-100">Changes</h2>
          <p>
            If this policy changes, the new version will be posted on this
            page with a new date at the top.
          </p>
        </div>

        <p className="pt-2 text-center">
          <a className="text-amber-300 underline" href="/">
            ← Back to your cabinet
          </a>
        </p>
      </section>

      <footer className="pb-10 text-center text-xs text-zinc-600">
        Living Code — $1.99, once. No subscription. Your cabinet is yours.
      </footer>
    </main>
  );
}
