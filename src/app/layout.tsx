import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import NextTopLoader from "nextjs-toploader";
import { ToastProvider } from "@/components/ui/ToastProvider";
import "./globals.css";

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["500", "600"],
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Programmer Zaman Purba",
    template: "%s | Programmer Zaman Purba",
  },
  description:
    "Kursus coding mandiri dengan alur belajar berurutan, kuis evaluasi, dan sertifikat kelulusan.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="id"
      className={`${playfair.variable} ${jakarta.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-cream font-sans text-ink">
        <NextTopLoader
          color="#B8E356"
          shadow="0 0 8px #B8E356, 0 0 4px #182218"
          height={3}
          showSpinner={false}
          initialPosition={0.08}
          crawlSpeed={200}
          speed={250}
          zIndex={1600}
        />
        {children}
        <ToastProvider />
      </body>
    </html>
  );
}
