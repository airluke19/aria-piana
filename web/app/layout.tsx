import type { Metadata, Viewport } from "next";
import { Footer } from "@/components/Footer";
import { Nav } from "@/components/Nav";
import { ThemeScript } from "@/components/ThemeScript";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aria Piana",
  description: "Qualità dell'aria nei comuni di Firenze, Pistoia e Prato con i dati ARPAT Toscana.",
};

export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f7" },
    { media: "(prefers-color-scheme: dark)", color: "#101012" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-dvh pb-28 md:pb-8">
        <Nav />
        <main className="mx-auto w-full max-w-6xl px-4 pt-4 md:px-6">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
