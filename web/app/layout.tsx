import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { LogoMark } from "./logo";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FitCheck",
  description: "Try on across stores, decide in one place.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-5">
          <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <LogoMark size={26} />
            FitCheck
          </Link>
          <nav className="flex gap-5 text-sm text-muted">
            <Link href="/demo" className="hover:text-ink">
              Demo
            </Link>
            <Link href="/judges" className="hover:text-ink">
              Judges
            </Link>
            <Link href="/privacy" className="hover:text-ink">
              Privacy
            </Link>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-16">{children}</main>
        <footer className="border-t border-line">
          <p className="mx-auto max-w-3xl px-5 py-6 text-xs text-muted">
            Built for HackTheFashion Global&apos;26 on the Clothsy AI try-on API. Try-ons are AI-generated previews: fit,
            colour and drape may differ from the real garment.
          </p>
        </footer>
      </body>
    </html>
  );
}
