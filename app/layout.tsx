import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Credit Wise — know where your money goes",
  description:
    "Upload credit card statements from Canadian banks and get clear, private spending insights.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
