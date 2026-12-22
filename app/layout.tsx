import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { cookies } from "next/headers";
import { AppNav } from "@/app/components/AppNav";
import { getCurrentUser } from "@/lib/auth";
import { THEME_COOKIE, toTheme } from "@/lib/theme";
import "./globals.css";

// Downloaded at build time and served from our own domain: visitors' browsers never contact Google for it.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Credit Wise — know where your money goes",
  description:
    "Upload credit card statements from Canadian banks and get clear, private spending insights.",
};

export const viewport: Viewport = { colorScheme: "light dark" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  const theme = toTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <html lang="en" className={inter.variable} data-theme={theme ?? undefined}>
      <body>
        <AppNav
          user={user ? { name: user.name, email: user.email, isAdmin: user.role === "admin" } : null}
          theme={theme}
        >
          {children}
        </AppNav>
      </body>
    </html>
  );
}
