import { RELEASES_URL } from "@/lib/site";

/** Loading the unpacked extension: FitCheck isn't on the Chrome Web Store (docs/PLAN.md, Decisions). */
export function InstallSteps() {
  return (
    <ol className="grid list-decimal gap-2 pl-5 text-[15px]">
      <li>
        {RELEASES_URL ? (
          <>
            Download <code className="font-mono text-sm">fitcheck-extension.zip</code> from the{" "}
            <a href={RELEASES_URL} className="font-semibold underline underline-offset-2">
              latest release
            </a>{" "}
            and unzip it.
          </>
        ) : (
          <>Download the extension zip from the project&apos;s GitHub releases and unzip it.</>
        )}
      </li>
      <li>
        In Chrome on a computer, open <code className="font-mono text-sm">chrome://extensions</code> and turn on{" "}
        <strong>Developer mode</strong> (top right).
      </li>
      <li>
        Click <strong>Load unpacked</strong> and choose the unzipped folder.
      </li>
      <li>Pin FitCheck from the puzzle-piece menu so its icon stays in the toolbar.</li>
    </ol>
  );
}
