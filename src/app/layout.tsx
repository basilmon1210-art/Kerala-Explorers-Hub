import type { Metadata } from "next";
import localFont from "next/font/local";
import "@/styles/globals.css";

// Bricolage Grotesque for headings, Inter for body text
const bricolage = localFont({
  src:"../../node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2",weight:"200 800",
  display: "swap",
  variable: "--font-bricolage",
});

const inter = localFont({
  src:"../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",weight:"100 900",
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: {
    default: "Kerala Explorer Hub",
    template: "%s | Kerala Explorer Hub",
  },
  description:
    "The definitive digital guide to Kerala, India — districts, beaches, backwaters, temples, hills, food and festivals.",
  icons: {
    icon: "/icon.png",
    apple: "/icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${bricolage.variable} ${inter.variable}`}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
