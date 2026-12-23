import type { Metadata } from "next";
import Link from "next/link";
import { STORES } from "@/lib/site";
import { InstallSteps } from "../install-steps";

export const metadata: Metadata = { title: "For judges · FitCheck" };

export default function Judges() {
  return (
    <article className="grid gap-10 pt-6">
      <header className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">For judges</h1>
        <p className="text-muted">
          About five minutes in Chrome on a computer. You need the access code from our Devpost submission&apos;s
          testing instructions. No time to install?{" "}
          <Link href="/demo" className="font-semibold text-ink underline underline-offset-2">
            See the recorded demo
          </Link>
          .
        </p>
      </header>

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">1. Install</h2>
        <InstallSteps />
      </section>

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">2. Set up and unlock live try-ons</h2>
        <ol className="grid list-decimal gap-2 pl-5 text-[15px]">
          <li>
            Open a product page on {STORES.join(", ")} and press <strong>Try on</strong>. The side panel opens.
          </li>
          <li>Tick the three consent boxes, then add a full-length photo of yourself.</li>
          <li>
            At the bottom of the panel, open <strong>Have an access code?</strong> and enter the code. The header shows{" "}
            <strong>3 uses left</strong>.
          </li>
        </ol>
      </section>

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">3. What to try</h2>
        <ol className="grid list-decimal gap-2 pl-5 text-[15px]">
          <li>Press Try on for products at two or three different stores, and keep browsing while they render.</li>
          <li>
            Open a finished item&apos;s <strong>Decision card</strong>: what its product page says in favour, what to
            watch for, and what the page leaves out.
          </li>
          <li>
            <strong>Pin</strong> two or three try-ons and press <strong>Compare</strong>: they appear side by side
            with FitCheck&apos;s pick and why.
          </li>
          <li>
            Remove a finished item and press Try on for it again: it comes back from the saved result, marked{" "}
            <em>no credit used</em>.
          </li>
        </ol>
      </section>

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">Good to know</h2>
        <ul className="grid list-disc gap-1.5 pl-5 text-[15px]">
          <li>
            Each live try-on uses one of our limited Clothsy credits, so a code unlocks 3. Failed try-ons are refunded.
          </li>
          <li>The Try on button appears only on product pages, not on category or search pages.</li>
          <li>Try-ons are AI-generated previews. They can&apos;t show true fit, and the decision cards say so.</li>
        </ul>
      </section>
    </article>
  );
}
