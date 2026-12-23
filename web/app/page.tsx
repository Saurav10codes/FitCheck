import Link from "next/link";
import { PHOTO_FACTS, STORES } from "@/lib/site";
import { InstallSteps } from "./install-steps";

const STEPS = [
  {
    title: "Try on from the product page",
    body: `On a product at ${STORES.join(", ")}, press Try on. In our tests a try-on took about 15 seconds; keep browsing while it renders.`,
  },
  {
    title: "Pin and compare",
    body: "Pin two or three try-ons, even from different stores, and see them side by side on you.",
  },
  {
    title: "See what the pages say",
    body: "Each item gets a decision card drawn only from its product page: fabric, fit notes, returns, price. FitCheck then picks one, or says the pages don't give enough to pick.",
  },
];

export default function Home() {
  return (
    <div className="grid gap-16 pt-10">
      <section className="grid gap-5">
        <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Try on across stores.
          <br />
          Decide in one place.
        </h1>
        <p className="max-w-xl text-lg text-muted">
          FitCheck is a Chrome extension that shows clothes from {STORES.slice(0, -1).join(", ")} and{" "}
          {STORES.at(-1)} on you, then compares them using what each product page actually says.
        </p>
        <div className="flex flex-wrap gap-3">
          <a href="#install" className="rounded-full bg-ink px-5 py-2.5 font-semibold text-white">
            Get the extension
          </a>
          <Link href="/judges" className="rounded-full border border-ink px-5 py-2.5 font-semibold">
            Judging FitCheck?
          </Link>
        </div>
      </section>

      <section className="grid gap-6">
        <h2 className="text-xl font-semibold">How it works</h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="grid content-start gap-2 rounded-2xl border border-line bg-white p-5">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-accent text-sm font-bold text-ink">
                {i + 1}
              </span>
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-sm text-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-4">
        <h2 className="text-xl font-semibold">Your photo</h2>
        <ul className="grid list-disc gap-1.5 pl-5 text-[15px]">
          {PHOTO_FACTS.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
        <p className="text-sm">
          <Link href="/privacy" className="font-semibold underline underline-offset-2">
            Read the privacy details
          </Link>
        </p>
      </section>

      <section id="install" className="grid gap-4">
        <h2 className="text-xl font-semibold">Install</h2>
        <InstallSteps />
        <p className="text-sm text-muted">
          Then open a product page on one of the four stores and press <strong>Try on</strong>. You must be 18 or
          older.
        </p>
      </section>
    </div>
  );
}
