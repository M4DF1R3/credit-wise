import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { loadCards } from "@/lib/cards-server";
import UploadPreview from "./UploadPreview";

export const metadata: Metadata = {
  title: "Upload a statement — Credit Wise",
};

export default async function UploadPage() {
  const user = await getCurrentUser();
  const cards = user ? await loadCards() : [];

  return (
    <main className="page">
      <section className="upload-head">
        <h1>Upload a statement</h1>
        <p className="lede">
          Download your transactions as a CSV file from your bank&apos;s website, then drop it here. You&apos;ll see
          exactly what we read before anything is saved. This page is for credit cards: upload chequing and savings
          transactions from the account&apos;s page under <Link href="/net-worth">Net worth</Link>.
        </p>
      </section>

      <UploadPreview signedIn={user !== null} initialCards={cards} />
    </main>
  );
}
