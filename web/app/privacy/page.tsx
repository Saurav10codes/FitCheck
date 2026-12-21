import type { Metadata } from "next";
import { GITHUB_URL, PHOTO_FACTS } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy · FitCheck" };

const SECTIONS: Array<{ title: string; items: string[] }> = [
  {
    title: "What FitCheck stores",
    items: [
      "An install record: a random install ID, a fingerprint of its access token, and when you agreed to the consent statements (and which version).",
      "For your photo: Clothsy's upload ID and a fingerprint (hash) of the file. Not the photo itself.",
      "Garment photos and product-page text from the products you try on.",
      "Finished try-on images, in private storage, opened only through short-lived links by your install.",
      "Decision cards and comparisons. These describe products, not you.",
    ],
  },
  {
    title: "What FitCheck doesn't collect",
    items: [
      "Your browsing history. The extension reads a store page on your device to show the Try on button; nothing leaves your browser until you press it.",
      "Your name, email or payment details.",
    ],
  },
  {
    title: "Services that process your data",
    items: [
      "Clothsy AI makes the try-ons from your photo and the garment photo. Its terms keep uploads for up to 90 days.",
      "Groq writes decision cards from product-page text and garment photos. It never receives your photo or a try-on.",
      "Supabase stores the records and images listed above. Vercel hosts the API and this site.",
    ],
  },
  {
    title: "Deleting your data",
    items: [
      "In the FitCheck side panel, press Delete my data. It removes your install record, your photo's upload IDs, your stored garment photos and try-on images from FitCheck's server, and clears everything the extension kept in your browser.",
      "Clothsy's own copy of an upload stops being usable after 24 hours and is deleted on Clothsy's schedule.",
    ],
  },
  {
    title: "Age",
    items: ["FitCheck is for people 18 and older. Only use a photo of yourself, or one you have permission to use."],
  },
];

export default function Privacy() {
  return (
    <article className="grid gap-8 pt-6">
      <header className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Privacy</h1>
        <p className="text-sm text-muted">Last updated 21 December 2026. FitCheck is a hackathon project, not a company.</p>
      </header>
      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">Your photo, in short</h2>
        <ul className="grid list-disc gap-1.5 pl-5 text-[15px]">
          {PHOTO_FACTS.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </section>
      {SECTIONS.map((section) => (
        <section key={section.title} className="grid gap-3">
          <h2 className="text-lg font-semibold">{section.title}</h2>
          <ul className="grid list-disc gap-1.5 pl-5 text-[15px]">
            {section.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
      {GITHUB_URL && (
        <p className="text-sm">
          Questions:{" "}
          <a href={`${GITHUB_URL}/issues`} className="font-semibold underline underline-offset-2">
            open an issue on GitHub
          </a>
          .
        </p>
      )}
    </article>
  );
}
