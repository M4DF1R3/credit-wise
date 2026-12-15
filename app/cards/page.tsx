import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { loadCards } from "@/lib/cards-server";
import CardsManager from "./CardsManager";

export const metadata: Metadata = { title: "Your cards — Credit Wise" };

export default async function CardsPage() {
  await requireUser();
  const cards = await loadCards();

  return (
    <main className="page">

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
