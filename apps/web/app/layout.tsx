import type { Metadata } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "ApplyPilot: German uni applications, filled in for you",
  description:
    "A Chrome extension that fills uni-assist, HISinOne and other German university portals from one encrypted profile, then stops before Submit so you can check and send it yourself.",
  openGraph: {
    title: "ApplyPilot",
    description: "Your German uni applications, filled in for you. You press Submit.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  );
}
