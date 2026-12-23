import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DEMO } from "@/lib/demo";
import { CardLines } from "./card-lines";
import { TryOnImage } from "./try-on-image";
import { Viewer } from "./viewer";

export const metadata: Metadata = { title: "Demo · FitCheck" };

const LETTERS = ["A", "B", "C"];

/** Recorded results, so anyone can see FitCheck without installing it or spending a credit. */
export default function DemoPage() {
  const { recordedAt, person, items, compare } = DEMO;
  if (!items.length) notFound();

  const compared = compare.keys.flatMap((key) => items.find((item) => item.key === key) ?? []);
  const pick = compared.find((item) => item.key === compare.pick);
  const stores = [...new Set(items.map((item) => item.store))].join(", ");
  const date = new Date(recordedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="grid gap-14 pt-6">
      <section className="grid gap-6">
        <header className="grid gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">See FitCheck without installing it</h1>
          <p className="max-w-xl text-muted">
            Real Clothsy try-ons, made with the extension on {stores} product pages and recorded on {date}.
            The shopper isn&apos;t a real person: their photo is AI-generated.
          </p>
        </header>
        <Viewer person={person} items={items} />
      </section>

      <section className="grid gap-5">
        <header className="grid gap-1.5">
          <h2 className="text-xl font-semibold">Compared side by side</h2>
          <p>
            <strong>FitCheck&apos;s pick: {pick ? pick.title : "none"}</strong>
            {pick && <span className="text-muted"> · {pick.store}</span>}
          </p>
          <p>{compare.headline}</p>
          {compare.reasons.length > 0 && (
            <ul className="grid list-disc gap-1 pl-5 text-sm text-muted">
              {compare.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
        </header>
        <ol className={`grid gap-5 ${compared.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {compared.map((item, i) => (
            <li key={item.key} className="grid content-start gap-3">
              <p className="flex justify-between text-sm">
                <span>
                  <strong>{LETTERS[i]}</strong> · {item.store}
                </span>
                {item === pick && <strong>Pick</strong>}
              </p>
              <TryOnImage src={item.image} title={item.title} />
              <div>
                <h3 className="font-semibold">{item.title}</h3>
                <p className="text-sm text-muted">{item.price ?? "Price not shown"}</p>
              </div>
              {item.card && <CardLines signals={item.card.signals} />}
            </li>
          ))}
        </ol>
      </section>

      <p className="text-sm text-muted">
        Want to see it on you?{" "}
        <Link href="/#install" className="font-semibold text-ink underline underline-offset-2">
          Install the extension
        </Link>
      </p>
    </div>
  );
}
