import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";
import Navbar from "@/components/Navbar";

const geist = Geist({ subsets: ["latin"] });

// metadataBase resolves every relative URL used in metadata below (and in
// any page's own generateMetadata) into an absolute one — required for
// Open Graph/Twitter image tags to be valid, and for search engines to
// treat this as the canonical domain rather than guessing.
export const metadata: Metadata = {
  metadataBase: new URL("https://gelcards.com"),
  title: "Gel Cards",
  description: "Your card collection tracker",
  openGraph: {
    siteName: "Gel Cards",
    type:     "website",
  },
  twitter: {
    card: "summary_large_image",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${geist.className} bg-[#0a0a0a] text-white min-h-screen`}>
        <Providers>
          <Navbar />
          {children}
        </Providers>
      </body>
    </html>
  );
}
