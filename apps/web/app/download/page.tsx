import type { Metadata } from "next";
import { SITE } from "@/lib/site";
import { StartDownload } from "./StartDownload";

export const metadata: Metadata = { title: "Downloading ApplyPilot", robots: { index: false } };

/** Starts the download through the Cloud server's counter (/dl), which adds one to a daily count and redirects to GitHub. */
export default function Download() {
  return (
    <main className="mx-auto max-w-xl px-6 py-24 text-center">
      <StartDownload url={SITE.countedDownloadUrl} />
      <h1 className="display text-[44px]">Your download is starting.</h1>
      <p className="mt-4 text-[17px] text-ink-2">
        If nothing happens, <a className="font-semibold underline" href={SITE.countedDownloadUrl}>download applypilot-chrome.zip</a>.
      </p>
      <p className="mt-8 text-[17px]">
        Then follow the <a className="font-semibold underline" href="/install">install steps</a>. It takes a minute.
      </p>
    </main>
  );
}
