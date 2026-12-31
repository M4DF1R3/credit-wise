import Link from "next/link";
import WelcomeBanner from "@/app/components/WelcomeBanner";
import { CardLink } from "./CardViews";

/** Shown before the first upload, and for a card nothing has been uploaded for. */
export default function NoTransactions({ firstName, allCardsHref }: { firstName?: string; allCardsHref?: string }) {
  return (
    <main className="page dash">
      <WelcomeBanner
        tag="Get started"
        title={`Welcome${firstName ? `, ${firstName}` : ""}!`}
        wave
        body="Upload a statement and your spending shows up here."
      />
      <section className="empty" aria-label="Spending insights">
        <p>{allCardsHref ? "No transactions on this card yet." : "No statements yet."}</p>
        <p>
          <Link href="/upload">Upload a statement</Link> to get started
          {allCardsHref && (
            <>
              , or <CardLink cardId={null} href={allCardsHref}>go back to all cards</CardLink>
            </>
          )}
          .
        </p>
      </section>
    </main>
  );
}
