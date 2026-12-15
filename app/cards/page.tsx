import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { loadCards } from "@/lib/cards-server";
import CardsManager from "./CardsManager";

export const metadata: Metadata = { title: "Your cards — Credit Wise" };

export default async function CardsPage() {
  await requireUser();
  const cards = await loadCards();

  return (
    <main className="page">
      <header className="nav nav-row">
        <Link href="/" className="logo">
          <span className="logo-mark" aria-hidden="true">◆</span> Credit Wise
        </Link>
        <div className="nav-actions">
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/upload">Upload</Link>
        </div>
      </header>

      <section className="upload-head">
        <h1>Your cards</h1>
        <p className="lede">
          Add the credit cards you upload statements for, so each statement lands on the right card. We only keep the
          bank, the card type and the last 4 digits.
        </p>
      </section>

      <CardsManager initialCards={cards} />
    </main>
  );
}
