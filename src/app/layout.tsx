import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import NextTopLoader from "nextjs-toploader";
import { ToastProvider } from "@/components/ui/ToastProvider";
import "./globals.css";

const playfair = localFont({
  src: [
    {
      path: "../../assets/fonts/playfair-display-variable.woff2",
      weight: "500 600",
      style: "normal",
    },
  ],
  variable: "--font-playfair",
  display: "swap",
  fallback: ["Georgia", "serif"],
  adjustFontFallback: "Times New Roman",
});

const jakarta = localFont({
  src: [
    {
      path: "../../assets/fonts/plus-jakarta-sans-400.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../assets/fonts/plus-jakarta-sans-500.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "../../assets/fonts/plus-jakarta-sans-600.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "../../assets/fonts/plus-jakarta-sans-700.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-jakarta",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
  adjustFontFallback: "Arial",
});

export const metadata: Metadata = {
  applicationName: "Programmer Zaman Purba",
  title: {
    default: "Programmer Zaman Purba",
    template: "%s | Programmer Zaman Purba",
  },
  description:
    "Kursus coding mandiri dengan alur belajar berurutan, kuis evaluasi, dan sertifikat kelulusan.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light",
  themeColor: "#F4F2EC",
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
