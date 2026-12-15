import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { sortCards, toUserCard, type UserCard } from "@/lib/cards";
import { createClient } from "@/lib/supabase/server";
import UploadPreview from "./UploadPreview";

export const metadata: Metadata = {
  title: "Upload a statement — Credit Wise",
};

/** The signed-in user's saved cards (RLS returns only their own). */
async function loadCards(): Promise<UserCard[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("cards").select("id, issuer, network, last4");
  return sortCards((data ?? []).map(toUserCard).filter((c): c is UserCard => c !== null));
}

export default async function UploadPage() {
  const user = await getCurrentUser();
  const cards = user ? await loadCards() : [];

  return (
    <main className="page">
      <header className="nav">
        <Link href="/" className="logo">
          <span className="logo-mark" aria-hidden="true">◆</span> Credit Wise
        </Link>
      </header>

      <section className="upload-head">
        <h1>Upload a statement</h1>
        <p className="lede">
          Download your transactions as a CSV file from your bank&apos;s website, then drop it here. You&apos;ll see
          exactly what we read before anything is saved.
        </p>
      </section>

      <UploadPreview signedIn={user !== null} initialCards={cards} />
    </main>
  );
}
