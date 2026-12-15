import type { Metadata } from "next";
import { AppNav } from "@/app/components/AppNav";
import { getCurrentUser } from "@/lib/auth";
import "./globals.css";

export const metadata: Metadata = {
  title: "Credit Wise — know where your money goes",
  description:
    "Upload credit card statements from Canadian banks and get clear, private spending insights.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  return (
    <html lang="en">
      <body>
        <AppNav user={user ? { email: user.email, isAdmin: user.role === "admin" } : null} />
        {children}
      </body>
    </html>
  );
}
