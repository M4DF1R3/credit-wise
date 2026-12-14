import Link from "next/link";

const features = [
  {
    title: "All your cards in one place",
    body: "Upload CSV statements from RBC, TD, BMO, Scotiabank, CIBC, Amex and more. We sort out the different formats.",
  },
  {
    title: "Spending, categorized",
    body: "Every purchase is sorted into categories automatically, so you can see what goes to groceries, dining and subscriptions.",
  },
  {
    title: "Private by design",
    body: "Your data is encrypted, raw statements are never stored, and you can delete everything at any time.",
  },
];

export default function Home() {
  return (
    <main className="page">
      <header className="nav">
        <span className="logo">
          <span className="logo-mark" aria-hidden="true">◆</span> Credit Wise
        </span>
      </header>

      <section className="hero">
        <h1>Know where your money goes.</h1>
        <p className="lede">
          Turn your credit card statements into clear spending insights. Built for
          Canadian banks, private by default.
        </p>
        <button className="cta" type="button" disabled>
          Sign in with Google <span className="soon">coming soon</span>
        </button>
        <p className="fine-print">
          Want a peek? <Link href="/upload">Preview a statement</Link> right in your browser. Nothing is uploaded.
        </p>
      </section>

      <section className="features" aria-label="Features">
        {features.map((f) => (
          <article key={f.title} className="feature">
            <h2>{f.title}</h2>
            <p>{f.body}</p>
          </article>
        ))}
      </section>

      <footer className="footer">© {new Date().getFullYear()} Credit Wise</footer>
    </main>
  );
}
