import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const display = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Brick Blaze — Ignite your home search",
  description:
    "AI-powered real estate intelligence. 3D property twins, hyper-local scoring, and real-time radar alerts for the homes you actually want.",
  keywords: [
    "real estate",
    "property search",
    "Ghar Radar",
    "home buying",
    "Brick Blaze",
  ],
  authors: [{ name: "Brick Blaze Labs" }],
  openGraph: {
    title: "Brick Blaze — Ignite your home search",
    description:
      "AI-powered real estate intelligence with real-time Ghar Radar alerts.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} ${display.variable} font-sans`}>
        {children}
      </body>
    </html>
  );
}
