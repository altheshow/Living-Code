export default function SupportPage() {
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="mx-auto w-full max-w-3xl px-4 pt-10 pb-2 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-300/80">
          Living Code
        </p>
        <h1 className="mt-2 font-serif text-4xl">Support</h1>
      </header>

      <section className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 text-sm leading-6 text-zinc-300">
        <p>
          <strong className="text-zinc-100">Need help?</strong> Email us at{" "}
          <a
            className="text-amber-300 underline"
            href="mailto:allanschoffer@icloud.com"
          >
            allanschoffer@icloud.com
          </a>
          . One person runs Living Code, so replies may take a day or two —
          but every message gets read.
        </p>

        <div>
          <h2 className="mb-1 font-serif text-xl text-zinc-100">
            Common questions
          </h2>
          <ul className="space-y-3">
            <li>
              <em>What do I get for $1.99?</em>
              <br />
              The full cabinet, unlocked for good. It is a one-time payment in
              Canadian dollars — no subscription, nothing recurring.
            </li>
            <li>
              <em>I paid but my cabinet is still locked.</em>
              <br />
              Sign in with the same account you paid with, then email us with
              the email address on your Stripe receipt and we will sort it
              out.
            </li>
            <li>
              <em>I lost my assistant key.</em>
              <br />
              Keys are shown once and cannot be recovered. Revoke the lost key
              in your Assistant keys panel and mint a new one.
            </li>
            <li>
              <em>Can my assistant see my Personal Insight drawer?</em>
              <br />
              No. That drawer is locked in the database itself — no key opens
              it, including yours.
            </li>
            <li>
              <em>Refunds</em>
              <br />
              The $1.99 unlock is a one-time payment and is not refundable.
              If you paid and can&apos;t get into your cabinet, email us — we
              will always help you get your access sorted out.
            </li>
            <li>
              <em>Can I delete my account and my data?</em>
              <br />
              Yes. Email us at{" "}
              <a
                className="text-amber-300 underline"
                href="mailto:allanschoffer@icloud.com"
              >
                allanschoffer@icloud.com
              </a>{" "}
              and we will delete your account and cabinet data.
            </li>
          </ul>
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
